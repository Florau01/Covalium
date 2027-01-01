// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
use std::path::Path;
use std::sync::atomic::{AtomicBool, AtomicU32, Ordering};
use std::sync::Mutex;

const MAX_BYTES: usize = 64 * 1024 * 1024;
/// Extension des documents ; elle vient de `marque/marque.json`, comme le nom et l'identifiant.
const DOCUMENT: &str = env!("MARQUE_EXTENSION");
const EXTENSIONS: [&str; 7] = [DOCUMENT, "svg", "png", "mol", "smi", "csv", "pdf"];

/// Nom proposé dans la boîte de dialogue : jamais un chemin, toujours une extension connue.
fn suggested_name(name: &str) -> Option<(String, &'static str)> {
    let base = Path::new(name).file_name()?.to_str()?;
    if base != name || base.contains('\\') || base.chars().any(char::is_control) {
        return None;
    }
    let ext = Path::new(base).extension()?.to_str()?.to_ascii_lowercase();
    let ext = EXTENSIONS.into_iter().find(|e| *e == ext)?;
    Some((base.to_owned(), ext))
}

/// Seul accès au disque de l'application : la personne choisit l'emplacement elle-même.
/// Renvoie `false` si elle annule.
#[tauri::command]
async fn save_file(window: tauri::WebviewWindow, name: String, bytes: Vec<u8>) -> Result<bool, String> {
    if bytes.len() > MAX_BYTES {
        return Err("Fichier trop volumineux".into());
    }
    let (name, ext) = suggested_name(&name).ok_or("Nom de fichier refusé")?;
    store(window, name, ext, bytes).await
}

const REFUSED: &str = "Enregistrement impossible à cet endroit";

#[cfg(desktop)]
async fn store(window: tauri::WebviewWindow, name: String, ext: &str, bytes: Vec<u8>) -> Result<bool, String> {
    let choice = rfd::AsyncFileDialog::new()
        .set_parent(&window)
        .set_file_name(name)
        .add_filter(ext, &[ext])
        .save_file()
        .await;
    match choice {
        None => Ok(false),
        Some(file) => file.write(&bytes).await.map(|()| true).map_err(|_| REFUSED.into()),
    }
}

/// Sélecteur de documents d'Android : il ne donne accès qu'au fichier créé, sans aucune permission de stockage.
#[cfg(mobile)]
async fn store(window: tauri::WebviewWindow, name: String, ext: &str, bytes: Vec<u8>) -> Result<bool, String> {
    use tauri_plugin_dialog::DialogExt;
    let (tx, rx) = std::sync::mpsc::channel();
    window.dialog().file().set_file_name(name).add_filter(ext, &[ext]).save_file(move |path| {
        let _ = tx.send(path);
    });
    tauri::async_runtime::spawn_blocking(move || {
        let Ok(Some(path)) = rx.recv() else { return Ok(false) };
        android::write(&window, &path.to_string(), &bytes).map(|()| true).map_err(|()| REFUSED.to_owned())
    })
    .await
    .map_err(|_| REFUSED.to_owned())?
}

/// Un document est un petit texte ; la page applique la même limite.
const MAX_DOCUMENT: u64 = 5_000_000;

/// Fichier choisi par la personne ou confié par le système. La page le contrôle comme tout fichier inconnu.
#[derive(serde::Serialize)]
struct Document {
    name: String,
    text: String,
    error: Option<&'static str>,
}

impl Document {
    fn refused(name: String, error: &'static str) -> Self {
        Document { name, text: String::new(), error: Some(error) }
    }

    /// Lit jusqu'au bout sans croire la taille annoncée : certains gestionnaires de fichiers d'Android disent zéro.
    fn read(name: String, from: impl std::io::Read) -> Self {
        use std::io::Read;
        let mut bytes = Vec::new();
        match from.take(MAX_DOCUMENT + 1).read_to_end(&mut bytes) {
            Err(_) => Self::refused(name, "illisible"),
            Ok(n) if n as u64 > MAX_DOCUMENT => Self::refused(name, "trop"),
            Ok(_) => Document { name, text: String::from_utf8_lossy(&bytes).into_owned(), error: None },
        }
    }

    /// Un vrai fichier seulement : ouvrir un tube ou un périphérique pourrait bloquer l'application.
    #[cfg(desktop)]
    fn open(path: &Path) -> Self {
        let name = path.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
        match std::fs::metadata(path) {
            Ok(m) if m.is_file() => std::fs::File::open(path).map_or_else(|_| Self::refused(name.clone(), "illisible"), |f| Self::read(name.clone(), f)),
            _ => Self::refused(name, "illisible"),
        }
    }
}

/// Fichiers confiés par le système, en attente d'être pris par la page.
#[derive(Default)]
struct Inbox(Mutex<Vec<Document>>);

/// Au-delà, le reste est ignoré : la page n'ouvre pas plus de vingt onglets.
const MAX_WAITING: usize = 20;

#[tauri::command]
fn take_opened(inbox: tauri::State<'_, Inbox>) -> Vec<Document> {
    inbox.0.lock().map(|mut list| std::mem::take(&mut *list)).unwrap_or_default()
}

/// Sélecteur d'Android, lu côté natif. `None` si la personne annule. Ailleurs, la page a son propre sélecteur.
#[tauri::command]
async fn open_file(window: tauri::WebviewWindow) -> Result<Option<Document>, String> {
    #[cfg(mobile)]
    {
        use tauri_plugin_dialog::DialogExt;
        let (tx, rx) = std::sync::mpsc::channel();
        window.dialog().file().pick_file(move |path| {
            let _ = tx.send(path);
        });
        tauri::async_runtime::spawn_blocking(move || match rx.recv() {
            Ok(Some(path)) => Ok(Some(android::read(&window, &path.to_string()))),
            _ => Ok(None),
        })
        .await
        .map_err(|_| "Fichier illisible".to_owned())?
    }
    #[cfg(desktop)]
    {
        let _ = window;
        Err("Le sélecteur est dans la page".into())
    }
}

/// Range les fichiers reçus, prévient la page et ramène la fenêtre devant.
fn receive(app: &tauri::AppHandle, documents: Vec<Document>) {
    use tauri::Manager;
    if let Ok(mut list) = app.state::<Inbox>().0.lock() {
        let room = MAX_WAITING.saturating_sub(list.len());
        list.extend(documents.into_iter().take(room));
    }
    if let Some(window) = app.get_webview_window("main") {
        #[cfg(desktop)]
        {
            let _ = window.unminimize();
            let _ = window.show();
            let _ = window.set_focus();
        }
        let _ = window.eval("dispatchEvent(new Event('fichiers'))");
    }
}

/// Fichiers cités dans une ligne de commande : « covalium dessin.covalium ». Le premier mot est le programme.
#[cfg(desktop)]
fn documents_in(args: impl IntoIterator<Item = String>, here: &Path) -> Vec<Document> {
    args.into_iter()
        .skip(1)
        .filter(|a| !a.is_empty() && !a.starts_with('-'))
        .take(MAX_WAITING)
        .map(|a| match tauri::Url::parse(&a) {
            Ok(url) if url.scheme() == "file" => url.to_file_path().unwrap_or_default(),
            _ => here.join(a),
        })
        .map(|path| Document::open(&path))
        .collect()
}

/// Lecture et écriture par le système d'Android, dans `packaging/android/Fichiers.kt`.
/// Le flux est refermé par celui qui l'a ouvert : le fournisseur note alors la vraie taille du fichier.
#[cfg(mobile)]
mod android {
    use super::{Document, MAX_DOCUMENT};
    use tauri::{Manager, Wry};

    pub struct Files(pub tauri::plugin::PluginHandle<Wry>);

    #[derive(serde::Serialize)]
    struct Request<'a> {
        uri: &'a str,
        path: String,
        limit: u64,
    }
    #[derive(serde::Deserialize)]
    struct Reply {
        name: Option<String>,
    }

    /// Copie de passage, dans le dossier privé de l'application, effacée aussitôt.
    fn passage(app: &impl Manager<Wry>) -> Result<std::path::PathBuf, ()> {
        use std::sync::atomic::{AtomicU32, Ordering};
        static RANK: AtomicU32 = AtomicU32::new(0);
        let dir = app.path().app_cache_dir().map_err(|_| ())?;
        std::fs::create_dir_all(&dir).map_err(|_| ())?;
        Ok(dir.join(format!("passage-{}", RANK.fetch_add(1, Ordering::Relaxed))))
    }

    pub fn write(app: &impl Manager<Wry>, uri: &str, bytes: &[u8]) -> Result<(), ()> {
        let path = passage(app)?;
        let done = std::fs::write(&path, bytes).map_err(|_| ()).and_then(|()| {
            let request = Request { uri, path: path.to_string_lossy().into_owned(), limit: 0 };
            app.state::<Files>().0.run_mobile_plugin::<Reply>("write", request).map(|_| ()).map_err(|_| ())
        });
        let _ = std::fs::remove_file(path);
        done
    }

    pub fn read(app: &impl Manager<Wry>, uri: &str) -> Document {
        let refused = || Document::refused(String::new(), "illisible");
        let Ok(path) = passage(app) else { return refused() };
        let request = Request { uri, path: path.to_string_lossy().into_owned(), limit: MAX_DOCUMENT + 1 };
        let document = match app.state::<Files>().0.run_mobile_plugin::<Reply>("read", request) {
            Ok(reply) => std::fs::File::open(&path).map_or_else(|_| refused(), |f| Document::read(reply.name.unwrap_or_default(), f)),
            Err(_) => refused(),
        };
        let _ = std::fs::remove_file(path);
        document
    }
}

/// Sites des sources citées dans l'application. Un test compare cette liste à `src/app/links.ts`.
const SOURCES: [&str; 26] = [
    "aflow.org",
    "chem.libretexts.org",
    "cxp.cengage.com",
    "doi.org",
    "employees.csbsju.edu",
    "en.wikipedia.org",
    "eur-lex.europa.eu",
    "fr.wikipedia.org",
    "github.com",
    "iopenshell.usc.edu",
    "mendeleev.readthedocs.io",
    "openstax.org",
    "organicchemistrydata.org",
    "periodic-table.rsc.org",
    "periodictable.com",
    "physics.nist.gov",
    "pmc.ncbi.nlm.nih.gov",
    "pubchem.ncbi.nlm.nih.gov",
    "pymatgen.org",
    "warwick.ac.uk",
    "www-nds.iaea.org",
    "www.ciaaw.org",
    "www.crystallography.net",
    "www.ecb.europa.eu",
    "www.gnu.org",
    "www2.chemistry.msu.edu",
];

/// Adresse d'une source connue, en https, sans identifiant ni port ; `None` pour tout le reste.
fn known_source(url: &str) -> Option<String> {
    if url.len() > 300 || !url.bytes().all(|b| b.is_ascii_alphanumeric() || b"-._~:/%()".contains(&b)) {
        return None;
    }
    let u = tauri::Url::parse(url).ok()?;
    let plain = u.scheme() == "https" && u.username().is_empty() && u.password().is_none() && u.port().is_none() && u.query().is_none() && u.fragment().is_none();
    (plain && SOURCES.contains(&u.host_str()?)).then(|| u.to_string())
}

/// Ouvre une source dans le navigateur du système. La fenêtre de l'application, elle, ne change jamais de page.
#[tauri::command]
async fn open_source(app: tauri::AppHandle, url: String) -> Result<(), String> {
    let url = known_source(&url).ok_or("Adresse refusée")?;
    browse(&app, url).map_err(|()| "Aucun navigateur trouvé".into())
}

#[cfg(desktop)]
fn browse(_: &tauri::AppHandle, url: String) -> Result<(), ()> {
    open::that_detached(url).map_err(|_| ())
}

#[cfg(mobile)]
fn browse(app: &tauri::AppHandle, url: String) -> Result<(), ()> {
    use tauri_plugin_opener::OpenerExt;
    app.opener().open_url(url, None::<&str>).map_err(|_| ())
}

/// Nombre de dessins qui ne sont pas encore dans un fichier.
#[derive(Default)]
struct Unsaved {
    count: AtomicU32,
    english: AtomicBool,
}

#[tauri::command]
fn set_unsaved(state: tauri::State<'_, Unsaved>, count: u32, english: bool) {
    state.count.store(count, Ordering::Relaxed);
    state.english.store(english, Ordering::Relaxed);
}

/// Demande confirmation avant de fermer la fenêtre s'il reste du travail non enregistré.
/// Sur un téléphone il n'y a pas de fenêtre à fermer : le travail est gardé d'office.
#[cfg(desktop)]
fn confirm_close(window: &tauri::Window, event: &tauri::WindowEvent) {
    use tauri::Manager;
    let tauri::WindowEvent::CloseRequested { api, .. } = event else { return };
    let state = window.state::<Unsaved>();
    let (count, english) = (state.count.load(Ordering::Relaxed), state.english.load(Ordering::Relaxed));
    if count == 0 {
        return;
    }
    api.prevent_close();
    let name = window.app_handle().package_info().name.clone();
    let window = window.clone();
    tauri::async_runtime::spawn(async move {
        let (title, text, quit, cancel) = match (english, count) {
            (false, 1) => (format!("Quitter {name} ?"), "Un dessin n’est pas enregistré dans un fichier.".to_owned(), "Quitter", "Annuler"),
            (false, n) => (format!("Quitter {name} ?"), format!("{n} dessins ne sont pas enregistrés dans un fichier."), "Quitter", "Annuler"),
            (true, 1) => (format!("Quit {name}?"), "One drawing is not saved to a file.".to_owned(), "Quit", "Cancel"),
            (true, n) => (format!("Quit {name}?"), format!("{n} drawings are not saved to a file."), "Quit", "Cancel"),
        };
        let answer = rfd::AsyncMessageDialog::new()
            .set_parent(&window)
            .set_level(rfd::MessageLevel::Warning)
            .set_title(title)
            .set_description(text)
            .set_buttons(rfd::MessageButtons::OkCancelCustom(quit.into(), cancel.into()))
            .show()
            .await;
        if matches!(answer, rfd::MessageDialogResult::Ok) || answer == rfd::MessageDialogResult::Custom(quit.into()) {
            let _ = window.destroy();
        }
    });
}

/// Reprend les dessins gardés sous l'ancien nom de l'application, une seule fois, sans toucher à l'original.
/// Seules des versions Linux ont été données sous ce nom.
#[cfg(target_os = "linux")]
fn adopt_former(app: &tauri::AppHandle) -> std::io::Result<()> {
    use tauri::Manager;
    let Ok(here) = app.path().app_local_data_dir() else { return Ok(()) };
    let former = here.with_file_name(env!("MARQUE_ANCIEN_ID"));
    if here.join(ADOPTED).exists() || !former.is_dir() {
        return Ok(());
    }
    std::fs::create_dir_all(&here)?;
    copy_tree(&former, &here, 0)?;
    std::fs::write(here.join(ADOPTED), "")
}
#[cfg(target_os = "linux")]
const ADOPTED: &str = ".ancien-repris";

/// Copie les fichiers absents de `to` ; les liens symboliques sont ignorés.
#[cfg(target_os = "linux")]
fn copy_tree(from: &Path, to: &Path, depth: u32) -> std::io::Result<()> {
    for entry in std::fs::read_dir(from)? {
        let entry = entry?;
        let target = to.join(entry.file_name());
        let kind = entry.file_type()?;
        if kind.is_dir() && depth < 12 {
            std::fs::create_dir_all(&target)?;
            copy_tree(&entry.path(), &target, depth + 1)?;
        } else if kind.is_file() && !target.exists() {
            std::fs::copy(entry.path(), target)?;
        }
    }
    Ok(())
}

/// La fenêtre n'ouvre jamais une autre page que l'application.
fn is_app(url: &tauri::Url) -> bool {
    matches!(url.scheme(), "tauri" | "blob") || url.host_str() == Some("tauri.localhost") || (cfg!(debug_assertions) && url.host_str() == Some("localhost"))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // Les modules sont préparés avant l'ouverture de la fenêtre, donc avant la première lecture des dessins gardés.
    let guard = tauri::plugin::Builder::<tauri::Wry>::new("navigation")
        .on_navigation(|_, url| is_app(url))
        .setup(|_app, _api| {
            // Un échec ici n'empêche pas l'application de s'ouvrir : l'ancien dossier reste intact.
            #[cfg(target_os = "linux")]
            let _ = adopt_former(_app);
            #[cfg(mobile)]
            {
                use tauri::Manager;
                _app.manage(android::Files(_api.register_android_plugin(&_app.config().identifier, "Fichiers")?));
            }
            Ok(())
        })
        .build();
    let builder = tauri::Builder::default();
    // Une seule fenêtre à la fois : deux écriraient au même endroit. Ce module passe en premier, avant toute lecture des dessins gardés.
    // Une seconde ouverture confie ses fichiers à la fenêtre déjà là, puis s'arrête.
    #[cfg(desktop)]
    let builder = builder.plugin(tauri_plugin_single_instance::init(|app, args, here| receive(app, documents_in(args, Path::new(&here)))));
    let builder = builder
        .manage(Unsaved::default())
        .manage(Inbox::default())
        .invoke_handler(tauri::generate_handler![save_file, set_unsaved, open_source, open_file, take_opened])
        .plugin(guard);
    #[cfg(desktop)]
    let builder = builder.on_window_event(confirm_close).setup(|app| {
        let here = std::env::current_dir().unwrap_or_default();
        let documents = documents_in(std::env::args_os().map(|a| a.to_string_lossy().into_owned()), &here);
        if !documents.is_empty() {
            receive(app.handle(), documents);
        }
        Ok(())
    });
    #[cfg(mobile)]
    let builder = builder.plugin(tauri_plugin_dialog::init()).plugin(tauri_plugin_fs::init()).plugin(tauri_plugin_opener::init());
    let app = builder.build(tauri::generate_context!()).expect("l’application n’a pas pu démarrer");
    app.run(|_app, _event| {
        // Mac et Android : le système donne les fichiers par ce message, au démarrage comme ensuite.
        #[cfg(any(target_os = "macos", target_os = "android"))]
        if let tauri::RunEvent::Opened { urls } = _event {
            let app = _app.clone();
            // À part : la lecture attend une réponse du fil principal d'Android.
            std::thread::spawn(move || {
                #[cfg(target_os = "macos")]
                let documents = urls.iter().filter_map(|u| u.to_file_path().ok()).map(|p| Document::open(&p)).collect();
                // Seulement ce qu'une autre application partage : jamais un chemin de fichier, qui pourrait viser le dossier privé de l'application.
                #[cfg(target_os = "android")]
                let documents = urls.iter().filter(|u| u.scheme() == "content").take(MAX_WAITING).map(|u| android::read(&app, u.as_str())).collect();
                receive(&app, documents);
            });
        }
    });
}

#[cfg(test)]
mod tests {
    #[cfg(target_os = "linux")]
    use super::copy_tree;
    use super::{documents_in, is_app, known_source, suggested_name, Document, DOCUMENT, MAX_DOCUMENT};

    #[test]
    fn accepte_les_noms_ordinaires() {
        assert_eq!(suggested_name("Acide lactique.svg"), Some(("Acide lactique.svg".into(), "svg")));
        assert_eq!(suggested_name(&format!("β-pinène.{DOCUMENT}")).unwrap().1, DOCUMENT);
        assert_eq!(suggested_name("tableau.CSV").unwrap().1, "csv");
    }

    /// `/proc` annonce zéro octet pour un contenu réel, comme le gestionnaire de fichiers de HyperOS.
    #[cfg(target_os = "linux")]
    #[test]
    fn lit_jusqu_au_bout_un_fichier_annonce_vide() {
        let path = std::path::Path::new("/proc/self/status");
        assert_eq!(std::fs::metadata(path).unwrap().len(), 0);
        let d = Document::open(path);
        assert!(d.error.is_none() && d.text.contains("Name:"), "{:?}", d.error);
    }

    #[test]
    fn refuse_un_fichier_trop_gros_ou_qui_n_en_est_pas_un() {
        assert_eq!(Document::read("x".into(), std::io::repeat(b' ')).error, Some("trop"));
        assert!(Document::read("x".into(), std::io::Read::take(std::io::repeat(b' '), MAX_DOCUMENT)).error.is_none());
        for path in ["/", "/dev/zero", "/absent"] {
            assert_eq!(Document::open(std::path::Path::new(path)).error, Some("illisible"), "{path}");
        }
    }

    #[test]
    fn trouve_les_fichiers_d_une_ligne_de_commande() {
        let dir = std::env::temp_dir().join(format!("ligne-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        std::fs::write(dir.join("mon dessin.covalium"), "{}").unwrap();
        let args = |list: &[&str]| std::iter::once("covalium").chain(list.iter().copied()).map(String::from).collect::<Vec<_>>();
        let names = |list: &[&str]| documents_in(args(list), &dir).into_iter().map(|d| (d.name, d.error)).collect::<Vec<_>>();
        assert_eq!(names(&["mon dessin.covalium"]), [("mon dessin.covalium".into(), None)]);
        let url = tauri::Url::from_file_path(dir.join("mon dessin.covalium")).unwrap();
        assert_eq!(names(&[url.as_str(), "--option", ""]), [("mon dessin.covalium".into(), None)]);
        assert_eq!(names(&["absent.covalium"]), [("absent.covalium".into(), Some("illisible"))]);
        assert!(names(&[]).is_empty());
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn refuse_les_chemins_et_les_extensions_inconnues() {
        for name in ["../../.bashrc", "/etc/passwd", "a/b.svg", "C:\\x.svg", "x.desktop", "x.sh", "x", "", ".svg", "a\n.svg"] {
            assert_eq!(suggested_name(name), None, "{name:?}");
        }
    }

    #[test]
    fn ouvre_seulement_les_sources_citees() {
        for url in ["https://fr.wikipedia.org/wiki/Fer", "https://fr.wikipedia.org/wiki/Mercure_(chimie)", "https://fr.wikipedia.org/wiki/%C3%89tain", "https://pubchem.ncbi.nlm.nih.gov/compound/23925", "https://doi.org/10.1088/1674-1137/abddae"] {
            assert_eq!(known_source(url).as_deref(), Some(url));
        }
        for url in [
            "http://fr.wikipedia.org/wiki/Fer", "https://example.com/", "https://fr.wikipedia.org.example.com/", "https://fr.wikipedia.org@example.com/", "https://a:b@fr.wikipedia.org/", "https://fr.wikipedia.org:8443/",
            "file:///etc/passwd", "javascript:alert(1)", "/bin/sh", "--help", "", "https://fr.wikipedia.org/?a=1&b=2", "https://fr.wikipedia.org/a b", "https://fr.wikipedia.org/\"&calc", "https://fr.wikipedia.org/\n", "https://fr.wikipédia.org/",
        ] {
            assert_eq!(known_source(url), None, "{url:?}");
        }
    }

    #[test]
    fn la_fenetre_ne_quitte_pas_l_application() {
        for (url, ok) in [("tauri://localhost/", true), ("http://tauri.localhost/", true), ("https://example.com/", false), ("https://tauri.localhost.example.com/", false), ("file:///etc/passwd", false), ("data:text/html,x", false)] {
            assert_eq!(is_app(&tauri::Url::parse(url).unwrap()), ok, "{url}");
        }
    }

    #[cfg(target_os = "linux")]
    #[test]
    fn reprend_les_anciens_dessins_sans_ecraser_les_nouveaux() {
        let root = std::env::temp_dir().join(format!("marque-{}", std::process::id()));
        let (from, to) = (root.join("ancien"), root.join("nouveau"));
        std::fs::create_dir_all(from.join("localstorage")).unwrap();
        std::fs::create_dir_all(to.join("localstorage")).unwrap();
        std::fs::write(from.join("localstorage/a"), "ancien").unwrap();
        std::fs::write(from.join("localstorage/b"), "ancien").unwrap();
        std::fs::write(to.join("localstorage/b"), "nouveau").unwrap();
        copy_tree(&from, &to, 0).unwrap();
        let read = |p: &str| std::fs::read_to_string(to.join(p)).unwrap();
        assert_eq!((read("localstorage/a").as_str(), read("localstorage/b").as_str()), ("ancien", "nouveau"));
        assert!(from.join("localstorage/a").exists());
        std::fs::remove_dir_all(root).unwrap();
    }
}
