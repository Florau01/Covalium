<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="public/logo-fonce.svg">
    <img src="public/logo-clair.svg" width="128" height="128" alt="Logo de Covalium">
  </picture>
</p>

# Covalium

**Français** · [English](README.en.md)

Un atelier de chimie complet, gratuit et sans publicité : dessiner des molécules, les voir en 3D et comprendre. Tout est calculé sur l’appareil, sans compte et sans connexion.

> Conçu et testé par Florentin RAUTU, développé avec l'aide d'une IA. L'application, elle, n'utilise aucune IA.

![Une molécule, sa vue 3D et son analyse R/S](docs/captures/molecule.png)

| Symétrie | Mécanismes |
|---|---|
| ![Axes et plans de l’ammoniac](docs/captures/symetrie.png) | ![Flèches courbes d’une estérification](docs/captures/mecanisme.png) |
| **Tableau périodique** | **Montages de TP** |
| ![Tableau périodique](docs/captures/elements.png) | ![Distillation fractionnée](docs/captures/montage.png) |

## Ce que fait l’application

- **Molécule** : dessin à la souris, au doigt ou au stylet, vue 3D, R/S et Z/E expliqués pas à pas, bibliothèque, SMILES et Molfile, export SVG, PNG et PDF.
- **Stéréochimie** : Cram, Newman et Fischer reliés, axes chiraux, faces Re/Si, comparaison de deux molécules, exercices.
- **Cyclohexane** : chaises et valeurs A, E2, SN2, époxydes, aldol.
- **Symétrie** : axes et plans animés, repère x, y, z, arbre de décision, tables de caractères, vibrations et orbitales.
- **Complexes** : stéréoisomères, décompte d’électrons, cycles catalytiques étape par étape, champ cristallin.
- **Réactivité** : benzène substitué, addition sur C=O, plus de 120 couples acide/base sourcés, oxydants et réducteurs.
- **Mécanismes** : flèches courbes vérifiées électron par électron, 159 exemples.
- **Éléments** : 118 fiches complètes, isotopes, cristaux en 3D, tableau à exporter en PDF.
- **Réactifs** : quantités, rendement, dilutions, étalonnage, cinétique, électrochimie.
- **Montage** : plus de 140 pièces qui s’emboîtent, 37 montages prêts.

Tout existe en français et en anglais, en thème clair ou sombre, sur ordinateur, tablette et téléphone.

## Quel fichier prendre ?

Les fichiers sont dans la page [**Releases**](https://github.com/Florau01/Covalium/releases/latest).

| Appareil | Fichier |
|---|---|
| Windows 10 et 11 | `Covalium_1.0.1_x64-setup.exe` |
| Mac, Apple Silicon ou Intel (macOS 12 ou plus récent) | `Covalium_1.0.1_universal.dmg` |
| Android 7 ou plus récent | `Covalium_1.0.1_android.apk` |
| Ubuntu, Debian, Pop!_OS, Mint | `Covalium_1.0.1_amd64.deb` |
| Fedora, openSUSE | `Covalium-1.0.1-1.x86_64.rpm` |
| Arch, Omarchy, EndeavourOS | `covalium-1.0.1-1-x86_64.pkg.tar.zst` |
| Autre Linux | `Covalium_1.0.1_x86_64.flatpak` ou `Covalium_1.0.1_amd64.AppImage` |
| iPhone, iPad, ou sans rien installer | la version web : [covalium.pages.dev](https://covalium.pages.dev) |

Pour un PC Linux ARM, prendre le fichier `arm64` ou `aarch64`. Le guide complet est dans [INSTALLER.md](INSTALLER.md).

### Avertissements normaux

L’application n’est pas signée par un certificat payant. Windows et macOS préviennent donc au premier lancement.

- **Windows**, « Windows a protégé votre ordinateur » : **Informations complémentaires**, puis **Exécuter quand même**.
- **Mac**, « Covalium ne peut pas être ouvert » : **Réglages Système**, **Confidentialité et sécurité**, tout en bas, **Ouvrir quand même**.
- **Android** : ouvrir l’APK, puis autoriser le navigateur ou l’application Fichiers à installer des applications. Covalium ne demande aucune permission, pas même l’accès à Internet.

`SHA256SUMS.txt` donne l’empreinte de chaque fichier, pour vérifier un téléchargement.

## Limites

Les résultats aident à étudier. Ils ne remplacent ni un cours, ni une fiche de sécurité, ni une vérification avant une manipulation. Les énergies viennent de champs de force (MMFF94, UFF) et restent approchées ; l’espace Réactivité applique les règles des cours, sans calcul d’énergie.

## Sources

Chaque fiche et chaque table de l’application cite ses sources, avec un lien. Les principales :

- **Stéréochimie** : recommandations IUPAC 2013 (P-92) ; algorithme vérifié sur la suite de Hanson et coll., *J. Chem. Inf. Model.* 2018, 58, 1755.
- **Complexes** : *Nomenclature of Inorganic Chemistry*, IUPAC 2005 (IR-9.3). Phosphines : Tolman, *Chem. Rev.* 1977, 77, 313.
- **Éléments** : CIAAW, NIST, NUBASE2020, mendeleev, pymatgen, Crystallography Open Database, AFLOW, règlement CLP.
- **pKa** : compilation de R. Williams, tables d’Evans et Ripin, de W. Reusch (MSU), de Reich et Bordwell, OpenStax.
- **Valeurs A** : table Cengage d’après Eliel et Wilen, W. Reusch (MSU).
- **Électrochimie** : IUPAC (équation de Levich), Wikipedia pour les potentiels et les conductivités ioniques.

Un doute, une erreur ? Ouvre une [**Issue**](https://github.com/Florau01/Covalium/issues) avec la source.

## Licence

© 2026 Florentin RAUTU. Logiciel libre, [GNU GPL v3](LICENSE), avec un [terme additionnel](MENTIONS.md) (article 7b) : toute version dérivée garde, dans son code et dans son écran « À propos », la mention

> **Basé sur Covalium, créé par Florentin RAUTU** — https://github.com/Florau01/Covalium

Pour citer Covalium dans un travail : [CITATION.cff](CITATION.cff), ou le bouton « Cite this repository » de GitHub.

Bibliothèques et polices : OpenChemLib (BSD-3-Clause), three.js, Preact et Tauri (MIT), pictogrammes Lucide (ISC), Atkinson Hyperlegible Next et Liberation Sans (OFL 1.1). Textes complets : [public/licences.txt](public/licences.txt) et [packaging/licences-natif.txt](packaging/licences-natif.txt).

Pour lire ou modifier le code : [docs/CODE.md](docs/CODE.md).
