// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
fn main() {
    // Nom, extension et ancien identifiant ne sont écrits que dans marque/marque.json.
    let path = "../marque/marque.json";
    println!("cargo:rerun-if-changed={path}");
    let brand: serde_json::Value = serde_json::from_str(&std::fs::read_to_string(path).expect("marque.json illisible")).expect("marque.json invalide");
    for (key, value) in [("MARQUE_EXTENSION", &brand["extension"]), ("MARQUE_ANCIEN_ID", &brand["former"]["id"])] {
        println!("cargo:rustc-env={key}={}", value.as_str().expect("marque.json incomplet"));
    }
    tauri_build::try_build(
        tauri_build::Attributes::new()
            .app_manifest(tauri_build::AppManifest::new().commands(&["save_file", "set_unsaved", "open_source", "open_file", "take_opened"])),
    )
    .expect("configuration Tauri invalide");
}
