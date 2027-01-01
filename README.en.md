<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="public/logo-fonce.svg">
    <img src="public/logo-clair.svg" width="128" height="128" alt="Covalium logo">
  </picture>
</p>

# Covalium

[Français](README.md) · **English**

A complete chemistry workshop, free and without ads: draw molecules, see them in 3D and understand them. Everything is computed on the device, with no account and no connection.

> Designed and tested by Florentin RAUTU, developed with the help of an AI. The app itself uses no AI.

![Catalytic cycle of the Suzuki-Miyaura coupling, dark theme](docs/captures/complexes-en.png)

| Symmetry | Mechanisms |
|---|---|
| ![Axes and planes of ammonia](docs/captures/symetrie.png) | ![Curly arrows of an esterification](docs/captures/mecanisme.png) |
| **Periodic table** | **Lab setups** |
| ![Periodic table](docs/captures/elements.png) | ![Fractional distillation](docs/captures/montage.png) |

## What the app does

- **Molecule**: draw with a mouse, a finger or a stylus, 3D view, R/S and Z/E explained step by step, library, SMILES and Molfile, SVG, PNG and PDF export.
- **Stereochemistry**: linked Cram, Newman and Fischer projections, chiral axes, Re/Si faces, comparison of two molecules, exercises.
- **Cyclohexane**: chairs and A values, E2, SN2, epoxides, aldol.
- **Symmetry**: animated axes and planes, x, y, z axes, decision tree, character tables, vibrations and orbitals.
- **Complexes**: stereoisomers, electron counting, catalytic cycles step by step, crystal field.
- **Reactivity**: substituted benzene, addition to C=O, more than 120 sourced acid/base pairs, oxidants and reductants.
- **Mechanisms**: curly arrows checked electron by electron, 159 examples.
- **Elements**: 118 full sheets, isotopes, crystals in 3D, table to export as PDF.
- **Reagents**: amounts, yield, dilutions, calibration, kinetics, electrochemistry.
- **Apparatus**: more than 140 pieces that snap together, 37 ready-made setups.

Everything exists in French and English, in light or dark theme, on computers, tablets and phones.

## Which file should I take?

The files are on the [**Releases**](https://github.com/Florau01/Covalium/releases/latest) page.

| Device | File |
|---|---|
| Windows 10 and 11 | `Covalium_1.0.1_x64-setup.exe` |
| Mac, Apple Silicon or Intel (macOS 12 or later) | `Covalium_1.0.1_universal.dmg` |
| Android 7 or later | `Covalium_1.0.1_android.apk` |
| Ubuntu, Debian, Pop!_OS, Mint | `Covalium_1.0.1_amd64.deb` |
| Fedora, openSUSE | `Covalium-1.0.1-1.x86_64.rpm` |
| Arch, Omarchy, EndeavourOS | `covalium-1.0.1-1-x86_64.pkg.tar.zst` |
| Other Linux | `Covalium_1.0.1_x86_64.flatpak` or `Covalium_1.0.1_amd64.AppImage` |
| iPhone, iPad, or nothing to install | the web version: [covalium.pages.dev](https://covalium.pages.dev) |

On an ARM Linux computer, take the `arm64` or `aarch64` file. More details in [INSTALLER.md](INSTALLER.md#english).

### Expected warnings

The app is not signed with a paid certificate, so Windows and macOS warn you the first time.

- **Windows**, “Windows protected your PC”: **More info**, then **Run anyway**.
- **Mac**, “Covalium cannot be opened”: **System Settings**, **Privacy & Security**, at the very bottom, **Open Anyway**.
- **Android**: open the APK, then allow the browser or the Files app to install apps. Covalium asks for no permission, not even Internet access.

`SHA256SUMS.txt` gives the fingerprint of each file, to check a download.

## Limits

The results help you study. They do not replace a course, a safety data sheet, or a check before an experiment. Energies come from force fields (MMFF94, UFF) and remain approximate; the Reactivity space applies textbook rules, without energy calculations.

## Sources

Every sheet and table in the app cites its sources, with a link. The full list is in the [French README](README.md#sources). Any doubt or mistake? Open an [**Issue**](https://github.com/Florau01/Covalium/issues) with the source.

## Licence

© 2026 Florentin RAUTU. Free software, [GNU GPL v3](LICENSE), with an [additional term](MENTIONS.md) (section 7b): every derived version keeps, in its code and in its “About” screen, the notice

> **Based on Covalium, created by Florentin RAUTU** — https://github.com/Florau01/Covalium

To cite Covalium in your work: [CITATION.cff](CITATION.cff), or GitHub’s “Cite this repository” button.

Libraries and fonts: OpenChemLib (BSD-3-Clause), three.js, Preact and Tauri (MIT), Lucide icons (ISC), Atkinson Hyperlegible Next and Liberation Sans (OFL 1.1). Full texts: [public/licences.txt](public/licences.txt) and [packaging/licences-natif.txt](packaging/licences-natif.txt).

To read or change the code: [docs/CODE.md](docs/CODE.md) (in French).
