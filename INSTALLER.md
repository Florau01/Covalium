# Installer Covalium

**Français** · [English](#english)

Les fichiers sont dans la page [**Releases**](https://github.com/Florau01/Covalium/releases/latest). Installer une nouvelle version par-dessus l’ancienne garde les dessins. Covalium ne se met pas à jour tout seul et ne se connecte jamais à Internet.

| Appareil | Fichier |
|---|---|
| Pop!_OS, Ubuntu, Debian | `Covalium_…_amd64.deb` ; ARM : `…_arm64.deb` |
| Omarchy, Arch, EndeavourOS | `covalium-…-x86_64.pkg.tar.zst` ; ARM : `…-aarch64.pkg.tar.zst` |
| Fedora, openSUSE | `Covalium-…x86_64.rpm` ; ARM : `…aarch64.rpm` |
| Autre Linux | `Covalium_…_x86_64.flatpak` ou `…_amd64.AppImage` ; ARM : `…_aarch64` |
| Windows 10 et 11 | `Covalium_…_x64-setup.exe` |
| Mac, Apple Silicon ou Intel (macOS 12 ou plus récent) | `Covalium_…_universal.dmg` |
| Android 7 ou plus récent, téléphone et tablette | `Covalium_…_android.apk` |
| iPhone, iPad | la version web : [covalium.pages.dev](https://covalium.pages.dev) |

## Linux

```sh
sudo apt install ./Covalium_*_amd64.deb              # Pop!_OS, Ubuntu, Debian
sudo pacman -U ./covalium-*-x86_64.pkg.tar.zst       # Omarchy, Arch
sudo dnf install ./Covalium-*.x86_64.rpm             # Fedora
flatpak install --user ./Covalium_*_x86_64.flatpak   # tout Linux avec Flatpak et Flathub
chmod +x Covalium_*.AppImage && ./Covalium_*.AppImage
```

Un double-clic sur un document `.covalium` l’ouvre dans l’application. L’AppImage, qui ne s’installe pas, ne peut pas le proposer : ouvrir alors le document depuis Covalium.

## Windows

« Windows a protégé votre ordinateur » : **Informations complémentaires**, puis **Exécuter quand même**. L’installateur n’est pas signé par un certificat payant. Il n’a pas besoin des droits d’administrateur.

## Mac

1. Ouvrir le `.dmg` et glisser Covalium dans Applications.
2. Ouvrir Covalium : macOS refuse la première fois.
3. **Réglages Système**, **Confidentialité et sécurité**, tout en bas : **Ouvrir quand même**.

## Android

1. Ouvrir l’APK depuis le téléphone ou la tablette.
2. Autoriser l’application qui l’a téléchargé (navigateur ou Fichiers) à installer des applications.

L’application ne demande aucune permission. Un document `.covalium` s’ouvre depuis le bouton **Ouvrir**, ou par « Ouvrir avec » dans l’application Fichiers.

## iPhone et iPad

Ouvrir [covalium.pages.dev](https://covalium.pages.dev) dans Safari, bouton **Partager**, **Sur l’écran d’accueil**. Ouvrir ensuite Covalium depuis cette icône, pas depuis Safari : les dessins y sont gardés à part.

---

# English

The files are on the [**Releases**](https://github.com/Florau01/Covalium/releases/latest) page. Installing a new version over the old one keeps your drawings. Covalium never updates itself and never connects to the Internet.

- **Windows 10 and 11**: `Covalium_…_x64-setup.exe`. “Windows protected your PC”: **More info**, then **Run anyway**. No administrator rights needed.
- **Mac**: open `Covalium_…_universal.dmg` and drag Covalium into Applications. macOS refuses the first time: **System Settings**, **Privacy & Security**, at the very bottom, **Open Anyway**.
- **Android 7 or later**: open `Covalium_…_android.apk` on the device, and allow the browser or the Files app to install apps.
- **Linux**: use the commands above, with the file for your system.
- **iPhone and iPad**: open [covalium.pages.dev](https://covalium.pages.dev) in Safari, **Share**, **Add to Home Screen**, then open Covalium from that icon.
