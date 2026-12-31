# Lire et modifier le code

Interface en français et en anglais : la traduction est dans `src/app/en.ts`, les textes des 118 éléments dans `scripts/elements`. `node scripts/textes.mjs` liste les textes sans traduction.

Limites connues : l’espace Réactivité applique les règles des cours, sans calcul d’énergie ; l’outil Mécanismes vérifie les électrons, pas la réactivité ; un relief est retiré quand l’atome change ; les hélicènes ne reçoivent pas de descripteur ; les structures de complexes sont idéalisées ; A/C n’est donné que s’il se lit sans numéros « prime ». Les prix des éléments sont des ordres de grandeur datés, et le taux euro/dollar est fixe.

## Utiliser le code

Il faut Node.js 22 ou plus récent ; l’application installée demande aussi Rust et les prérequis de Tauri.

```sh
npm ci
npm run dev        # version de travail, http://localhost:5173
npm test           # tests de chimie, de données et de rendu
npm run build      # version web dans dist/
npm run e2e        # tests d’interface sur dist/ ; MOTEUR=firefox ou webkit, PART=1/3, ONLY="partie du nom"
npm run app        # application native
xvfb-run dbus-run-session -- node tests/e2e/native.mjs   # pilote l’application Linux compilée
```

## Nom, logo et version

- `marque/marque.json` : nom affiché, identifiant, extension des fichiers, couleur de fond des icônes, adresse du projet.
- `marque/logo/` : le logo et ses icônes, à ne pas redessiner, étirer ni recolorer.
- `package.json` : numéro de version.

Après un changement, `npm run marque` met à jour la configuration native et copie les icônes. Après un changement de bibliothèque, `npm run licences` refait la liste des licences.

## Fabriquer toutes les versions

Sur GitHub, onglet **Actions**, **Versions**, **Run workflow**. Cocher « Ranger les fichiers dans une version du dépôt » pour les retrouver dans **Releases**. Le même travail se lance en poussant une étiquette `v1.2.3`.

Android : l’APK n’est signé que si le dépôt contient deux secrets, `ANDROID_CLE_BASE64` et `ANDROID_CLE_MOT_DE_PASSE`. Sans la même clé, une nouvelle version ne peut pas remplacer l’ancienne.

## Mettre le site en ligne

1. Vérifier l’éditeur et l’hébergeur dans `marque/site.json` : la loi les exige. Ils sont remplis pour Cloudflare Pages.
2. `npm run build:site`, puis envoyer tout le contenu de `dist/`, en HTTPS.

Les en-têtes de sécurité sont prêts pour Netlify et Cloudflare Pages (`_headers`), Apache (`.htaccess`), Vercel (`vercel.json`) et nginx (`nginx.conf.txt`). GitHub Pages ne permet pas d’en ajouter ; la politique de sécurité inscrite dans la page y reste active.

## Organisation

| Dossier | Rôle | Dépend de |
|---|---|---|
| `src/core` | Molécule, Molfile, SMILES, moteur CIP, projections, cyclohexane, groupes ponctuels, complexes, quantités | rien |
| `src/bench` | Verrerie et schémas de montage | `core` |
| `src/draw` | Géométrie, opérations d’édition, rendu SVG | `core` |
| `src/worker` | Calculs en arrière-plan (OpenChemLib) | `core` |
| `src/view3d` | Rendu 3D (three.js) | types de `worker` |
| `src/app` | Interface (Preact) ; chaque espace n’est chargé qu’à son ouverture | tout le reste |
| `src-tauri` | Application native | `dist` |
| `marque` | Nom, logo, hébergeur | rien |
| `packaging` | Android, Linux et licences | `marque` |

Un test vérifie que `src/core` reste indépendant.

## Sécurité

- Politique de sécurité stricte : aucun script en ligne, aucune évaluation de code, aucun appel réseau externe. Les en-têtes du site interdisent aussi de l’afficher dans une autre page.
- Fichiers ouverts : taille limitée, chaque champ validé, champs inconnus ignorés. `tests/unit/hostile.test.ts` soumet aux lecteurs des milliers de documents abîmés.
- Calculs dans des workers, interrompus s’ils durent trop longtemps.
- Application native : cinq commandes exposées. Enregistrer un fichier à l’endroit choisi dans la fenêtre du système, lire un fichier choisi de la même façon (Android), recevoir un document ouvert par le système, signaler les dessins non enregistrés, ouvrir dans le navigateur une page d’une liste fixe de sources. Un test pilote l’application compilée et vérifie que le reste est refusé.
- Android : aucune permission, pas même Internet. Flatpak : ni réseau, ni accès aux dossiers.
- Les liens vers les sources sont tous dans `src/app/links.ts` ; rien n’est chargé depuis ces sites.
- Export CSV et copie du tableau : une cellule ne peut pas devenir une formule de tableur.
- Fabrication : actions officielles de GitHub seulement, figées à une version exacte ; failles connues des bibliothèques cherchées à chaque fois (`npm audit`, `cargo audit`).
- `freezePrototype` reste désactivé dans Tauri : l’interface ne démarre pas avec.

## Origine des données

Chaque fiche et chaque table de l’application cite ses sources ; leurs adresses sont dans `src/app/links.ts`. Les valeurs corrigées à la main portent la leur dans `scripts/elements/donnees.py`.

- Suite de validation CIP : Hanson, Musacchio, Mayfield, Vainio, Yerin, Redkin, *J. Chem. Inf. Model.* 2018, 58, 1755. Ses fichiers ne sont pas distribués ici, faute de licence claire : sans `tests/fixtures/compounds_2d.sdf` et `compounds.smi` (https://github.com/CIPValidationSuite/ValidationSuite), les tests concernés sont passés.
- Flèches courbes : convention de l’IUPAC (doi 10.1351/goldbook.08160). Les exemples sont produits par `scripts/mecanismes/construit.ts`.
- Champ cristallin : modèle additif des charges ponctuelles, comparé aux niveaux publiés par Krishnamurthy et Schaap, *J. Chem. Educ.* 1969, 46, 799.
- Police des PDF : Atkinson Hyperlegible Next, complétée de quelques signes de Liberation Sans (OFL 1.1), par `scripts/pdf/police.py`.
- Montages : MIT Digital Lab Techniques Manual, Nichols (LibreTexts), Cornell EHS pour la distillation sous vide.

Chaque fichier source rappelle la licence (GNU GPL v3) et renvoie au terme additionnel de `MENTIONS.md`.
