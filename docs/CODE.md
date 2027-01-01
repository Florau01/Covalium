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
python3 tests/e2e/webkitgtk.py   # vraie molette, pavé tactile et clics dans WebKitGTK, sous X11 et Wayland (labwc)
```

## Nom, logo et version

- `marque/marque.json` : nom affiché, identifiant, extension des fichiers, couleur de fond des icônes, adresse du projet.
- `marque/logo/` : le logo et ses icônes, à ne pas redessiner, étirer ni recolorer.
- `package.json` : numéro de version.

Après un changement, `npm run marque` met à jour la configuration native et copie les icônes. Après un changement de bibliothèque, `npm run licences` refait la liste des licences.

## Fabriquer toutes les versions

Sur GitHub, onglet **Actions**, **Versions**, **Run workflow** : tout est fabriqué et essayé, rien n'est publié. Pour publier, lancer ensuite **Publier** sur `main` avec le numéro de cette fabrication : il range dans **Releases** les fichiers essayés, sans les refaire. Il refuse si un seul essai a échoué, dans les navigateurs compris, si l'APK n'a pas la clé de la 1.0.0 ou si la version existe déjà.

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
- Série spectrochimique : ordre de C. Schaller, *Reactivity in Chemistry*, https://employees.csbsju.edu/cschaller/reactivity/coordchem/coordchem%20spectrochem.htm. La pyridine y est avant l’ammoniac, comme sur https://en.wikipedia.org/wiki/Spectrochemical_series. L’oxalate y est avant l’eau, comme dans LibreTexts 11.5 (https://chem.libretexts.org/Courses/Saint_Marys_College_Notre_Dame_IN/CHEM_431%3A_Inorganic_Chemistry_(Haas)/CHEM_431_Readings/11%3A_Ligand_Field_Theory_(LFT)_and_Crystal_Field_Theory_(CFT)_of_Octahedral_Complexes/11.05%3A_The_Effect_of_Ligands_and_the_Spectrochemical_Series) ; Wikipédia les met dans l’autre sens.
  - Donneur ou accepteur π : règle de la même page de C. Schaller (autre doublet sur l’atome lié : donneur ; atome lié déjà pris dans une liaison π : accepteur). Pyridine et bipy accepteurs π faibles, NH3 et en donneurs σ seulement : LibreTexts 10.4.4. NCS⁻ donneur π sur le chrome(III) : https://koreascience.kr/article/JAKO200302727014804.pdf
- Police des PDF : Atkinson Hyperlegible Next, complétée de quelques signes de Liberation Sans (OFL 1.1), par `scripts/pdf/police.py`.
- Montages : MIT Digital Lab Techniques Manual, Nichols (LibreTexts), Cornell EHS pour la distillation sous vide.
  - Agitation mécanique chauffée, agitateur au centre, réfrigérant et ampoule sur les côtés, cols parallèles : https://smartlabs.co.za/products/flasks-round-bottom-3-necks-angular-500ml-24-29-centre-19-26-side ; pinces et reflux : https://openbooks.lib.msu.edu/orgchemlabmanual/chapter/suggested-reaction-setups/
  - Ampoule à décanter, bouchon ôté : https://chem.libretexts.org/Courses/Meredith_College/Organic_I_Techniques/06%3A_Extraction/6.04%3A_Extraction_Procedure
  - Calorimètre, couvercle traversé par le thermomètre : OpenStax, https://louis.pressbooks.pub/chemistry1/chapter/calorimetry-9-2/
  - Voltampérométrie, barbotage puis balayage de diazote, évent : Elgrishi et coll., *J. Chem. Educ.* 2018, 95, 197 (doi 10.1021/acs.jchemed.7b00361) ; Pine Research, https://pineresearch.com/wp-content/uploads/2018/01/DRA10072-Conducting-Electrochemical-Experiments-in-an-Inert-Atmosphere-REV001.pdf
  - Évaporateur rotatif, pompe reliée au réfrigérant : https://engineering.purdue.edu/Powerlab/Pages/MainPages/files/RotaryEvaporatorSOP2019.pdf
  - Gamme d’étalonnage, plus concentrée donc plus absorbante : https://chem.libretexts.org/Courses/Triton_College/General_Chemistry_II_Lab_Manual/01:_Beer's_Law
  - Distillation sous vide, allonge à plusieurs ballons et tête de Claisen : Nichols, https://chem.libretexts.org/Bookshelves/Organic_Chemistry/Organic_Chemistry_Lab_Techniques_(Nichols)/07:_Technique_Summaries/7.23:_Vacuum_Distillation

Chaque fichier source rappelle la licence (GNU GPL v3) et renvoie au terme additionnel de `MENTIONS.md`.
