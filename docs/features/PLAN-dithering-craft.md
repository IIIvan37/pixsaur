# PLAN — Un tramage de graphiste

**Date** : 2026-12-01 · **Statut** : cadrage clos, D0, D1, D1b, D4, D2 et D3 livrées, bouton ↺ livré par la PR #363, cache des cartes livré par la PR #364, cache raster livré par la PR #365, mémoire des clés livrée par la PR #366, tileset supprimé par la PR #367, ↺ partagé livré par la PR #369 · **Branches** : une par tranche, `feat/dithering-d<n>`

> Le tramage actuel applique la même règle partout : même matrice, même
> diffusion, que le pixel soit dans un aplat ou sur un contour, en mode 0 ou en
> mode 1. Un graphiste CPC, lui, ne trame pas un contour, tient compte du pixel
> deux fois plus large du mode 0, et ne trame qu'entre deux couleurs proches.
> Ce plan apprend ces trois gestes au tramage.
>
> Les décisions portent le préfixe **D-Q**. Construire outside-in via le skill
> `new-feature-hexa`, cœur pur en `tdd-cycle`, chaque tranche close par
> `quality-gate`.

## Où on en est

- **Cadrage clos** le 2026-12-01 (D-Q1 à D-Q9) ; D-Q10 à D-Q13 ajoutées en
  D1 et D1b, D-Q14 et D-Q15 au jugement et à la revue de D1b, D-Q16 au début
  de D4 et D-Q17 au choix de la règle (2026-12-02).
- **D0 livrée** par la PR #354 : banc générique dans
  `src/libs/pixsaur-color/src/map/bench/`, faits CPC dans
  `src/domain/cpc/dither-bench-screens.ts`, spec
  `src/domain/cpc/dither-bench.spec.ts` (exclue de Stryker).
  `pnpm bench:dither <label>` écrit `.bench/dither/<label>/` et la page
  `.bench/dither/index.html`.
- **D1 livrée** par la PR #355 (facteur 0,5, Bayer n × 2n) ; banc à quatre
  écrans (D-Q11). Classique mode 0, pixels isolés `main` → `d1` : Bayer 4×4
  838 → 252, Floyd-Steinberg 11 694 → 6 566.
- **Raster corrigé** par la PR #356 : activer le raster garde `widePixels`
  et les corrections (D-Q6), et remplace Ostromoukhov par Bayer 2×2.
- **D1b livrée** par la PR #357 : `denoiseAtom` (actif pour un nouveau projet),
  `prepareDitherSource` (`src/domain/cpc/dither-source.ts`) appelé par
  `ditherImage` et `ditherRaster`, capacité `sharedDitherSource` (D-Q14,
  D-Q15).
- **D4 livrée par la PR #358** (D-Q16, D-Q17) :
  - `hueKeepingPalettes` (`src/libs/pixsaur-color/src/map/keep-hue.ts`)
    donne à chaque ligne un masque `allowedAt(x)`, calculé sur le pixel
    source avant le tramage ; les modes le passent à `findClosestColorIndex`
    par `closestIndex` ou `writeClosest`, Yliluoma2 l'applique dans sa
    propre boucle ;
  - règle `pair` retenue (D-Q17) : `DitheringConfig.keepHue` est un
    booléen ; sans lui, le rendu ne change pas ;
  - interrupteur « Garder la teinte » : actif pour un nouveau projet
    (`ditheringAtom`), inactif pour une session ancienne, masqué sans
    tramage ;
    `runDither` n'applique la règle que si le tramage tourne
    (`isDitheringActive`, déplacé dans `map-and-dither.ts`) ;
  - une palette de ligne de plus de 31 couleurs garde la recherche sans
    masque (masque sur 32 bits) ; sans effet sur CPC (16 couleurs au plus) ;
  - sous mapping distinct, l'interrupteur reste visible sans effet, comme
    celui du débruitage ;
  - banc : mesure `hueLost`, `pnpm bench:dither <label> [keep-hue]`.
    La spec fige aussi la cible de D4 (dégradé vertical, classique mode 0)
    avec la règle active. `hueLost` y vaut 0 par construction : il ne mesure
    pas la bande grisâtre visible au milieu (cause non établie).
    Pixels isolés en classique mode 0 : sans règle 20 636, `pair` 137 371
    (`neutrals`, retirée : 192 081) ;
  - gate : 259 fichiers de test verts, jscpd 29 clones (= base), knip
    = base, Stryker 83,58 %, sans survivant dans le code de D4 ;
  - revue `code-review` faite et corrigée (types `LinePalette` dans
    `line-palette.ts`, `CandidateMask` et `isAllowed` dans
    `find-closest.ts`, `writeClosest` partagé par Bayer, blue noise et
    Yliluoma1) ;
  - `simplify` fait : garde unique dans `runDither`, masques calculés
    d'avance (plus de copie de l'image ni de cache par ligne), teintes de
    la palette calculées une fois, `closestIndex` partagé, `ALL_COLORS` ;
  - la PR signale la hausse des pixels isolés, règle active par défaut.
- **Limites connues du rendu** : fond du disque cyan et rose en classique
  mode 1 (stratégie `exhaustive-contrast`) ; avec `pair`, haut du dégradé
  bleu en aplat marine et bande grisâtre au milieu.
- **Bug d'Ostromoukhov corrigé par la PR #359** (mergée le 2026-12-02) : sur
  les lignes de droite à gauche, la boucle traitait aussi `x = -1` et
  réécrivait le dernier pixel de la ligne du dessus ; condition `x !== xEnd`
  désormais. 20 empreintes Ostromoukhov du banc changent, plus celle du
  snapshot D4. `feat/dithering-d4` est rebasée sur `main` ;
  `hueKeepingPalettes` est revenu à un tableau de masques par ligne.
- **Suites non faites** : le débruitage se recalcule à chaque cran du curseur
  d'intensité (15 à 30 ms ; atome dédié) ; le filtre bilatéral peut
  précalculer ses poids (gain estimé ×3 à ×5).
- **D2 livrée par la PR #360** (D-Q18) :
  - `edgeStrengths` (Sobel, zone morte sous une marche de 8), `errorPassing`,
    `thresholdKept` dans `pixsaur-color/src/map/edge-strength.ts` ;
    `runDither` passe `edges` aux dix modes qui tramment, raster compris ;
    Yliluoma 2 a sa règle à part (D-Q18) ;
  - réglage `DitheringConfig.edgeAttenuation` : 50 % pour un nouveau projet
    (choisi au banc le 2026-12-02), absent = 0 pour une session ancienne ;
    curseur « Atténuation sur les contours », masqué sans tramage, en EGX et
    en Mode R ;
  - banc : `pnpm bench:dither <label> [keep-hue] [edges=<0..1>]` ; mesure
    corrigée (référence selon la règle de teinte, prédicat `keepsHue`) ;
    snapshots D2 en classique mode 0 et Plus mode 0 ;
  - banc à 50 % / 100 % (264 rendus, keep-hue) : tramage sur les contours
    −43 % / −92 %, pixels tramés −3 % / −6 %, isolés −4 % / −6 % ; dégradés
    et peau inchangés ;
  - sur le Plus, Yliluoma 1 garde un pixel tramé sur le contour de
    `diagonal` à 100 % (`ditheredOnEdges=1`) : à signaler dans la PR ;
  - `code-review` et `simplify` faits ; gate : knip 41/18/1 et jscpd 29
    clones sous la base, Stryker 83,30 % (`dither-source.ts` 100 %).
- **Suites de D2 non faites** :
  - Yliluoma 2 choisit la 2e couleur selon la seule cellule de Bayer, pas
    selon la place du pixel entre les deux couleurs, et son erreur n'est lue
    par aucun voisin. Le corriger (rapport de mélange comme le vrai
    Yliluoma 2) rendrait inutile sa règle à part dans D-Q18. Change son
    rendu : PR à part ;
  - le banc refait la règle de teinte hors du tramage (`keepsHue`,
    `nearestColours`). Plus profond : une fonction qui prépare les palettes
    du tramage, et `applyNoDither` qui respecte `allowedAt` ; la référence
    du banc devient `applyNoDither` sur ces palettes ;
  - les entrées des ditherers (`bufCS, width, height, palettes, distFn,
    edges`) en un seul objet ;
  - les contours se recalculent à chaque passe, même quand seule
    l'intensité change (1,8 ms).
- **Floyd-Steinberg corrigé par la PR #361** : le voisin du dessous était testé en
  `x − 1`, la colonne 0 n'envoyait jamais d'erreur vers le bas. Les voisins
  viennent désormais d'une seule table `FS_KERNEL` (`[dx, dy, poids]`), d'où
  se déduisent le test de bord, l'index et le masque de ligne. Le voisin
  bas-gauche était aussi testé sur la ligne `y` : sans effet, l'écriture
  tombait hors du tableau. 22 empreintes `floydSteinberg` sur 27 changent
  (dont la cible D4 et les deux cibles D2) ; les 5 autres n'ont pas d'erreur
  à envoyer depuis la colonne 0.
- **Suites relevées à la revue de Floyd-Steinberg** :
  - les boucles de diffusion de Floyd-Steinberg et d'Atkinson sont presque
    identiques ; les fusionner change le rendu d'Atkinson (il copie le
    tampon et applique l'intensité avant de borner l'erreur) : PR à part ;
  - Ostromoukhov écrit encore à la main son test de bord et son index
    (`idx3 - xStep * 3 + w3`) ; justes aujourd'hui, mais le même piège.
- **D3 livrée par la PR #362** (D-Q19, mergée le 2026-12-02), branche
  `feat/dithering-d3`, partie de `main` après la PR #361 :
  - fait : `srgbToOklab` (`space/oklab.ts`), `oklabDistance` dans
    `getDistanceFn` ; `findTwoClosest` (`metric/find-closest.ts`), repris
    par Yliluoma 2 ; `contrastStrengths` (`map/contrast-strength.ts`,
    rampe `CONTRAST_RAMP` = 0,2) ; `runDither` passe `attenuationMap`, max
    des contours et du contraste (paramètre `edges` renommé
    `attenuation`) ; `DitheringConfig.contrastThreshold`, absent = pas de
    seuil ; curseur « Seuil de contraste » (0–100, le haut = pas de seuil) ;
    banc `contrast=<0..1>` ;
  - banc (keep-hue, contours 50 %) : seuil 0,3 → tramés −27 %, isolés
    −74 % (classique mode 0 : −43 % / −91 %) ; seuil 0,4 → −7 % / −23 %,
    classique mode 0 inchangé ; le Plus ne bouge presque pas ;
  - défaut d'un nouveau projet : seuil 0,3 (choix de l'utilisateur) ;
    session ancienne sans seuil = pas de seuil ; snapshot D3 du banc :
    `shapes` en classique et Plus mode 0, réglages d'un nouveau projet
    (`shapes` classique : isolés 44 610 → 4 715) ;
  - revue (`code-review`) : `Oklab` et `oklabGap` partagés entre
    `oklabDistance` et `contrastStrengths` ; borne ±64 fixe (D-Q20) ;
    `isolated` mesurée sur le Plus (`farApart` = `4 × 34²`) ;
  - rampe réglée au banc, seuil 0,3 (tramés / isolés, dix modes) : 0,05 →
    classique mode 0 −55 % / −98 %, mode 1 −82 % / −82 %, frontière nette ;
    0,1 → −43 % / −91 %, mode 1 −68 % / −72 % ; 0,2 (retenue) → −24 % /
    −67 %, mode 1 −43 % / −52 %, transition douce ;
  - le seuil 0,3 ne change aucun pixel sur le Plus : ses 16 couleurs,
    choisies près de l'image, ne sont presque jamais à plus de 0,3 l'une de
    l'autre. Il y agit sous 0,2 (Plus mode 0, seuil 0,2 : isolés 4 652 →
    245). Défaut 0,3 gardé par l'utilisateur en connaissance de cause ;
  - `simplify` : cache OKLab par couleurs de ligne (keep-hue crée une ligne
    par rangée), `findTwoClosest` n'écrit plus que dans `out`, fixtures de
    tests partagées (`__tests__/dithering-fixtures.ts`) ;
  - gate verte : 3 254 tests, knip 41 / 18 / 1 et jscpd 29 (= base) ;
    Stryker 84,36 % (seuil 72), `oklab.ts` 100 %, le mutant survivant de
    `findTwoClosest` tué (masque vide) ;
  - PR #362 ouverte vers `main` (2026-12-02).
- **Suites relevées à la revue de D3, hors tranche** :
  - la carte de contraste refait une passe des couleurs les plus proches
    (≈ 11 ms à 160 × 200) à chaque aperçu, même quand seule l'intensité
    change : la garder en cache avec les contours ;
  - `isolated` mesure « loin » en redmean, avec un seuil par machine ;
    l'`oklabGap` de D3 donnerait un seuil unique (refaire les bases du
    banc) ;
  - « pas de seuil » vaut `undefined`, pas 1 : un seuil de 1 coupe déjà
    tout (écart OKLab max ≈ 1), le curseur deviendrait `val / 100` comme
    les contours, mais une session stockerait 1 ;
  - `errorPassing`, `thresholdKept` et `attenuationMap` iraient dans un
    `map/attenuation.ts` ;
  - `oklabDistance` convertit les deux couleurs à chaque appel : à revoir
    avant de proposer la métrique à l'utilisateur.
- **Bouton ↺ livré par la PR #363** (demande de l'utilisateur, 2026-12-02),
  partie de `main` après la PR #362 :
  - `PixsaurSlider` prend une prop optionnelle `defaultValue`. Le ↺ est
    dans la ligne du libellé, visible seulement hors défaut, désactivé avec
    le curseur. Libellé repris du catalogue : « Réinitialiser à la valeur
    par défaut » ;
  - Intensité → défaut du mode (`getDefaultDitheringIntensity`) ; contours
    et seuil de contraste → `NEW_PROJECT_DITHERING` (`store/config/
    dithering.ts`, la valeur initiale de `ditheringAtom`). Une session
    ancienne sans seuil montre le ↺, qui pose le seuil 0,3 ;
  - réglages de l'image → `defaultAdjustments` (le préréglage Neutre),
    canaux Rouge / Vert / Bleu compris. « Pas de bouton sur RVB » vise le
    `RgbSlider` de l'éditeur de palette, pas ces canaux ;
  - pas de bouton sur Ligne ni sur les dimensions personnalisées.
  - vérifié à l'œil par l'utilisateur. Le ↺ reprend le style de
    `TuningSlider`, maintenant partagé dans `slider.module.css` ;
  - `code-review` et `simplify` faits, gate verte (3 265 tests, knip 69,
    jscpd 29 = base) ;
  - intensité = défaut du mode et ↺ sur R/V/B : choix de l'utilisateur à
    la revue (2026-12-06).
- **Cache des cartes de tramage** (suites de D2 et de D3), branche
  `perf/dithering-map-cache`, partie de `main` après la PR #363 :
  - `contrastGaps` (sans seuil) séparé de `strengthsFromGaps` ;
    `contrastStrengths` supprimé ;
  - `map/dither-maps.ts` : `DitherMaps`, `uncachedDitherMaps`,
    `cachedDitherMaps()`. La clé contient tout ce que la passe lit
    (pixels, couleurs par ligne, masques `allowedAt`, `distFn` par
    identité). Le cache écrit la clé dans un de ses deux buffers et la
    compare en place : aucune allocation une fois chaud. L'instance vit
    dans la closure de `createQuantizer`, sans état global ;
  - 160 × 200, tous réglages : 16,0 → 11,6 ms par aperçu ;
  - `code-review` et `simplify` faits. Non retenus : une seule copie de la
    source pour les deux cartes, la découpe `prepareDither` /
    `ditherPrepared` (seulement si un profil montre une clé > 1 ms) ;
  - suite possible : `hueKeepingPalettes` (≈ 3,5 ms) dans le même cache.
- **Cache raster**, PR #365 : le chemin raster reçoit son propre
  `cachedDitherMaps()`, un par store Jotai (`rasterDitherMapsAtom`, atom
  dérivé sans dépendance). `ditherRaster` et `applyDitheringWithRaster`
  exigent `ditherMaps`. 160 × 200, FS, 16 couleurs, 50 changements raster,
  contours et seuil : 17,5 → 10,5 ms par aperçu (médiane sur 20).
- **Mémoire des clés**, PR #366 : clé en deux parts, pixels en
  `Float32Array` (copie exacte) et reste en `Float64Array`. Un drapeau par
  ligne remplace le `NO_MASK` par pixel, et `gapsKey` décrit une seule fois
  la forme de la clé. 160 × 200 : ≈ 3,7 → 1,7 Mo par cache (2,2 Mo avec
  masques). `code-review` et `simplify` faits.
- **Atelier tileset supprimé**, livré par la PR #367 (décision d'Ivan,
  2026-12-06). Le détail est dans les rapports
  `2026-12-06-remove-tileset-workshop*.md`. `useSessionPersistence` reprend
  sa forme d'avant le tileset. `forgetTilesetDatabase` part une fois dans
  `main.tsx`, à retirer en 1.16.0.
- **↺ partagé et espacement du panneau Dithering**, livrés par la PR #369
  (2026-12-06) : `SliderResetButton` (`ui/slider`) sert à `PixsaurSlider`
  et à `TuningSlider` (`disabled`, `aria-label` Lingui). Chaque
  `SettingSwitch` de `dithering-controls.tsx` reçoit la marge basse du
  slider (`--spacing-md`) : chaque contrôle de la colonne est suivi du même
  espace. Contrôle visuel d'Ivan fait. Détail dans les rapports
  `2026-12-06-slider-reset-spacing*.md`.
- **Suites relevées à la revue de la PR #369, hors étape** :
  - la marge basse de `.container` (`slider.module.css`) règle l'espace
    hors du slider. La retirer, et espacer chaque parent par son seul
    `gap`. PR séparée, avec un contrôle visuel d'environ 6 conteneurs
    (dimensions, RGB, raster et Mode R, ajustements, popover raster). Le
    `marginBottom` de `SettingSwitch` part avec elle ;
  - `TuningSlider` n'a pas de prop `disabled` : aucun appelant n'en a
    besoin aujourd'hui ;
  - « Réinitialiser à 50 » garde le 50 en dur, à côté de `defaultValue={50}`.
- **Prochaine action** : demander à Ivan l'étape suivante. Options : le
  retrait de la marge du slider (ci-dessus), une suite de D3 ou du cache
  (`hueKeepingPalettes` dans le cache, `map/attenuation.ts`), ou autre chose.

## Constat de départ

Relevé du 2026-12-01 sur `main` (`5afa10a`).

- **Tout le tramage tourne sur le CPU.** `ImageProcessor` n'a pas de méthode
  de tramage (`src/libs/pixsaur-adapter/interfaces.ts:46-90`). Le GPU ne fait
  que les réglages d'image et l'aperçu raster.
- **Algorithmes** : `DitheringMode` (`src/libs/pixsaur-color/src/quant/quantize.ts:19-36`)
  et le registre `DITHER_MODES` (`src/libs/pixsaur-color/src/map/map-and-dither.ts:938-1023`) :
  `none`, `floydSteinberg`, `ostromoukhov`, `blueNoise`, `bayer2x2`,
  `bayer4x4`, `bayer8x8`, `ylioluma1`, `ylioluma2`, `atkinson`,
  `halftone4x4`.
- **Chemin d'un réglage** : `ditheringAtom` (`src/app/store/config/dithering.ts:23`)
  → `previewImageAtom` → `ditherImage` (`src/preview/application/dither-image.ts:59`)
  → `quantizer.dither` → `mapAndDither` (`map-and-dither.ts:1068`).
  `ditherImage` ne reçoit du mode CPC que `width` et `height`
  (`dither-image.ts:33`).
- **Le mode 0 n'est connu d'aucun tramage.** Les matrices Bayer sont carrées
  (`map-and-dither.ts:7-57`) et `applyBayerDither` (`:480`) suppose une
  matrice carrée. `cpcPixelAspect` existait, mais seul le tileset s'en
  servait (supprimé le 2026-12-06 avec l'atelier tileset).
- **Contours** : le tileset sautait le tramage sur un masque binaire de
  contours (supprimé le 2026-12-06 avec l'atelier tileset). Le Sobel de
  l'atelier image est un réglage d'image appliqué avant le crop (`src/app/store/image/image.ts:67`) : il ne
  peut pas servir de masque au moment du tramage.
- **Erreur bornée** : l'interrupteur « Correction diffusion (anti-bavure) »
  borne déjà l'erreur à ±64 et ramène le pixel dans la boîte de la palette
  (`map-and-dither.ts:139-193`).
- **Distance perceptuelle** : `ColorSpace` ne vaut que `'RGB'`
  (`src/libs/pixsaur-color/src/type.ts:1`). La distance par défaut est
  redmean (`metric/distance.ts:156`). `deltaE2000Distance` et `cie76` existent
  (`:79`, `:25`) mais `getDistanceFn` ne les expose pas. Pas d'OKLab.
  Yliluoma2 trouve déjà les deux couleurs les plus proches (`map-and-dither.ts:440-455`).
- **Aucun test d'image de référence** dans le dépôt. Les specs de tramage
  testent des propriétés sur de petits tableaux
  (`src/libs/pixsaur-color/src/map/__tests__/`).

## Décisions

- **D-Q1 — Chemin standard d'abord.** Les trois gestes s'appliquent au chemin
  `mapAndDither`. Le chemin raster masque déjà la diffusion d'erreur. EGX
  et Mode R gardent leurs propres tramages et restent hors périmètre.
- **D-Q2 — CPU seulement.** La diffusion d'erreur est séquentielle et ne se
  porte pas en shader. Le tramage reste dans `pixsaur-color`, sans nouvelle
  méthode sur `ImageProcessor`.
- **D-Q3 — Le banc de comparaison avant tout réglage.** Chaque tranche change
  l'aspect visuel. D0 livre de quoi voir et mesurer ce changement.
- **D-Q4 — Matrice plus haute que large en mode 0.** En pixels mode 0, une
  cellule de 4 de large sur 8 de haut fait un carré à l'écran. Une matrice
  8 × 4 au sens largeur × hauteur aggraverait l'effet « briques ».
- **D-Q5 — Contours calculés à la résolution CPC.** Le masque se calcule sur
  l'image réduite, juste avant le tramage, pas sur la source.
- **D-Q6 — Un interrupteur « Pixels larges » pour le mode 0.** Actif par
  défaut pour un nouveau projet, inactif pour un projet existant : aucun rendu
  ne change sans le vouloir.
- **D-Q7 — Atténuation progressive sur les contours.** L'erreur propagée vaut
  `erreur × (1 − force du contour)`, avec un curseur d'intensité. Pas de
  frontière franche entre zone tramée et zone nette.
- **D-Q8 — OKLab pour le seuil de contraste.** Ajouté dans `pixsaur-color` et
  exposé par `getDistanceFn`. CIEDE2000 coûte trop cher sur 32 000 pixels à
  chaque aperçu.
- **D-Q9 — Une PR par tranche, empilées.** Chaque tranche est utile seule.
  La branche d'une tranche part de celle de la tranche précédente, et sa PR
  la vise ; on n'attend pas le merge pour avancer. Après le merge (squash)
  d'une PR, rebaser la suivante sur `main` avec `git rebase --onto main
  <ancienne base>` et changer la base de sa PR.
- **D-Q10 — Débruitage bilatéral juste avant la quantification.** Décidé le
  2026-12-01 au jugement de D1 : un graphiste débruite la source avant de
  choisir ses couleurs, sinon le tramage amplifie le grain. Un filtre
  bilatéral pur dans `pixsaur-color`, sur le CPU, appliqué à la résolution
  CPC après le resize. Il lisse le grain et garde les contours ; un médian
  effacerait les traits d'un pixel. Le réglage `median` existant (avant le
  crop) ne bouge pas. Le banc passe ses sources par ce filtre dès D1 ;
  l'étape de l'application est la tranche D1b.
- **D-Q11 — Chaque tranche vaut pour le CPC et le Plus.** Le banc a quatre
  écrans (classique et Plus, modes 0 et 1) et choisit la palette de chaque
  image comme l'application. Une palette fixe ne dit rien du Plus, qui
  choisit 16 couleurs parmi 4 096 selon l'image.
- **D-Q12 — Garder la teinte.** Décidé le 2026-12-01 au jugement de D1 : sur
  le classique, le milieu d'un dégradé bleu tombe sur le gris, plus proche
  pour toute distance (le classique n'a pas de bleu moyen désaturé). Un
  graphiste tramerait deux bleus. Le tramage d'une couleur saturée évite les
  couleurs neutres. Tranche D4, après D1b.
- **D-Q13 — Débruitage de D1b.** Décidé le 2026-12-01 au début de D1b :
  - actif pour un nouveau projet, inactif pour une session ancienne, comme
    D-Q6 ;
  - un interrupteur seul, aux réglages du banc (5 × 5, σ spatial 1, σ
    couleur 25) ;
  - en mode 0, un voisin horizontal compte deux fois plus loin ;
  - appliqué dans `ditherImage`, à l'image normalisée (résolution CPC dans
    tous les modes de resize). EGX et Mode R tramant ailleurs, ils n'en
    profitent pas (capacité `sharedDitherSource`). Le raster en profite
    depuis D-Q14 ;
  - la palette reste choisie sur l'image source recadrée
    (`quantizationSourceImageAtom`) : le débruitage touche le tramage, pas le
    choix des couleurs. Le banc, lui, choisit la palette sur l'image
    débruitée.
- **D-Q14 — Le raster prend aussi « Pixels larges » et le débruitage.**
  Décidé le 2026-12-01 au jugement de D1b : les deux interrupteurs
  disparaissaient dès qu'un raster portait un changement, et le rendu raster
  les ignorait. Le raster trame par le même `runDither` que le chemin
  standard ; le use-case `ditherRaster` (`src/raster/application/`) applique
  donc les deux réglages, avec la même règle du mode 0. Les rasters restent
  choisis sur l'image non débruitée, comme la palette en D-Q13. Revient sur
  D-Q1 pour le raster seulement ; EGX et Mode R restent hors périmètre.
- **D-Q15 — Pas de débruitage sans tramage.** Décidé le 2026-12-02 à la revue
  de D1b : en mode `none` ou à intensité 0, le chemin standard débruitait
  quand même, le raster non. Les deux chemins ne débruitent plus que si le
  tramage tourne, et l'interrupteur se masque sans tramage.
- **D-Q16 — Garder la teinte : deux règles comparées au banc.** Décidé le
  2026-12-02 au début de D4. Aucun mode ne choisit un couple : les onze
  cherchent la couleur la plus proche du pixel décalé (seuil ou erreur).
  L'encadrement se calcule sur le pixel source, avant tout décalage : sur le
  pixel décalé, un seuil Bayer sort la moitié des cellules de l'encadrement
  et le gris revient (essayé, puis abandonné). `keepHue`
  (`pixsaur-color/src/map/keep-hue.ts`) donne à chaque `LinePalette` un
  masque `allowedAt(x)` que les onze modes passent à
  `findClosestColorIndex`. Quand deux couleurs de la teinte du pixel
  l'encadrent (une plus sombre, une plus claire), on compare au banc :
  - `neutrals` : les couleurs neutres sortent des candidats ;
  - `pair` : seules les deux couleurs qui encadrent restent candidates.

  Exclusion franche, sans pénalité à régler. Si rien n'encadre le pixel, rien
  ne change. Un interrupteur « Garder la teinte » suit la règle de D-Q6 :
  actif pour un nouveau projet, inactif pour une session ancienne.
- **D-Q17 — La règle `pair` est retenue.** Décidé le 2026-12-02 par
  l'utilisateur, au vu du banc (colonnes `d4-*`). Avec `neutrals`, l'erreur
  part vers d'autres teintes (orange, sarcelle, magenta sur Floyd-Steinberg
  classique mode 0) ; `pair` garde la teinte. `neutrals` est retirée et
  `keepHue` devient un booléen. Comme le débruitage (D-Q15), la règle ne
  s'applique que si le tramage tourne : sans tramage, elle changerait encore
  la couleur la plus proche.

- **D-Q18 — Contours : atténuation progressive partout.** Décidé le
  2026-12-02 au début de D2 :
  - force du contour : Sobel 3 × 3 sur chaque canal de l'image réduite et
    débruitée, le canal le plus fort, ramenée entre 0 et 1 et multipliée par
    le curseur. En mode 0 avec « Pixels larges », un voisin horizontal compte
    deux fois plus loin ;
  - zone morte, ajoutée le 2026-12-02 au vu du banc : une marche de moins de
    8 entre deux aplats vaut 0, puis la force monte en ligne droite jusqu'à 1
    pour une marche de 64. Le grain que le débruitage laisse (force 0,08 à
    0,11 sur les dégradés et la peau) amputait sinon le tramage des dégradés
    de 3 % en moyenne à 100 % ;
  - diffusion d'erreur : l'erreur passe avec le facteur
    `1 − max(force de l'émetteur, force du receveur)`. Un pixel de contour
    n'envoie ni ne reçoit d'erreur, sinon il serait encore tramé ;
  - tramages ordonnés : le seuil est multiplié par `1 − force`, même règle
    que la diffusion, sans frontière franche ;
  - Yliluoma 2, amendé le 2026-12-02 : décaler son seuil n'atténuait rien,
    car la moitié des cellules prend la 2e couleur à toute intensité. La
    barre de la 2e couleur monte donc avec le contour : une cellule la prend
    à partir de `1 − (1 − force) / 2`, de la moitié des cellules à aucune.
    La part de la cellule ne couvre que `0,5 ± intensité / 2` : sous une
    intensité de 1, la 2e couleur disparaît avant la pleine force (à
    intensité 0,5, dès la force 0,5) ;
  - réglage `DitheringConfig.edgeAttenuation` (0 à 1, absent = 0) : une
    session ancienne garde son rendu. Le défaut d'un nouveau projet se
    choisit au banc (0, 50 % et 100 % comparés) ;
  - le tileset garde son masque : il est abandonné.
- **D-Q19 — Seuil de contraste : écart entre les deux couleurs, sur la
  carte de D2.** Décidé le 2026-12-02 au début de D3 :
  - contraste d'un pixel : distance OKLab entre les deux couleurs de sa ligne
    les plus proches du pixel source, parmi celles que « Garder la teinte »
    autorise. Calculé avant le tramage, comme les masques de D4 ;
  - transition progressive, comme D-Q7 : la force vaut 0 sous le seuil puis
    monte en ligne droite jusqu'à 1 ; la largeur de la rampe se règle au
    banc ;
  - la force de contraste et celle des contours se combinent par leur
    maximum dans la carte que `runDither` passe aux dix modes (raster
    compris) ; Yliluoma 2 garde sa règle de D-Q18. Revient sur le
    branchement en deux temps prévu en D3 ;
  - OKLab entre dans `getDistanceFn` en fin de liste : `redmean` reste la
    distance par défaut ;
  - réglage absent = pas de seuil pour une session ancienne ; le défaut d'un
    nouveau projet se choisit au banc.
- **D-Q20 — La borne d'erreur de ±64 reste fixe.** Décidé le 2026-12-02 à
  la revue de D3 : le seuil de contraste traite déjà la bavure entre
  couleurs éloignées, que la borne devait limiter. Un réglage de plus
  doublerait ce curseur sans geste de graphiste distinct.

## Tranches

### D0 — Banc de comparaison

- Des images de test **générées par du code**, sans fichier binaire ni
  question de licence : dégradés horizontal et vertical, aplat couleur peau
  légèrement bruité, contours nets et traits fins, diagonales, disque.
- Une spec passe chaque image dans `mapAndDither` pour chaque algorithme et
  les modes 0 et 1. Elle fige une empreinte du buffer d'index en snapshot. Un
  changement de rendu fait échouer la spec. On l'accepte en mettant le
  snapshot à jour, en connaissance de cause.
- Un script écrit une planche avant/après dans `.bench/` (git-ignoré).
- Deux mesures objectives, reprises par les tranches suivantes : le nombre de
  pixels tramés sur un contour (D2), et le nombre de pixels isolés loin de
  tous leurs voisins (D3).

### D1 — Ratio 2:1 en mode 0

- Le ratio de pixel entre dans `DitheringConfig`, derrière l'interrupteur
  « Pixels larges » (D-Q6). Livré sous la forme d'un booléen `widePixels` :
  le ratio 2:1 est fixe (`HORIZONTAL_FACTOR`, `tallBayerMatrix`).
- Bayer : matrices 2 × 4, 4 × 8 et 8 × 16 (largeur × hauteur) en mode 0 ;
  `applyBayerDither` accepte une matrice rectangulaire. Halftone 4 × 4 garde
  sa matrice carrée.
- Diffusion (Floyd-Steinberg, Atkinson, Ostromoukhov) : poids horizontaux
  réduits par rapport aux poids verticaux en mode 0. Les poids exacts se
  règlent au banc. Seul le voisin de la même ligne compte comme horizontal :
  les diagonales gardent leur poids.
- Suites relevées à la revue de D1, hors tranche :
  - ~~activer le raster remplace la config de tramage et perd `widePixels`~~ :
    corrigé après D1, `setRasterEnabledAtom` ne change plus que le mode et
    l'intensité, et remplace aussi Ostromoukhov qu'il oubliait ;
  - ~~avec le seuil « loin » unique, `isolated` vaut 0 sur le Plus~~ :
    corrigé en D3, le Plus compte loin au-delà de deux niveaux sur le vert
    (`4 × 34²`), le classique au-delà d'un (`4 × 128²`) ;
  - le banc reprend le chemin CPU (`cpu-processor.ts`) ; l'app en `auto`
    passe par le GPU, sa palette peut différer ;
  - `{ scaleX, scaleY }` est déclaré en ligne dans `hasWidePixels` et
    `DitherImageInput.modeConfig`, à côté du `{ x, y }` de `cpcPixelAspect` ;
  - la liste des tramages qui tiennent compte de `widePixels` vit à trois
    endroits : `WIDE_PIXEL_MODES`, `bayerMatrix`, `DITHER_MODES`.

### D1b — Débruitage avant le tramage

- Le filtre bilatéral (D-Q10) devient une étape du tramage, derrière un
  interrupteur (D-Q13). Il s'applique à l'image normalisée, dans
  `ditherImage`.
- Le banc débruite dans `runBenchImage` : comparer avec et sans débruitage
  ne demande plus de toucher aux fixtures.
- Suite possible : griser l'interrupteur sous mapping distinct, où le
  débruitage ne s'applique pas.

### D4 — Garder la teinte (après D1b)

- Une couleur saturée ne se trame pas avec une couleur neutre (gris, blanc,
  noir) quand deux couleurs de sa teinte l'encadrent. Cible du banc : le
  dégradé bleu du classique, mode 0, sans gris.
- À cadrer au début de la tranche : règle dans le choix du couple à tramer,
  ou pénalité de chroma dans la distance.

### D2 — Atténuation sur les contours

- Une magnitude de gradient (Sobel) pure dans `pixsaur-color`, calculée sur
  l'image réduite.
- Le masque de contours du tileset reste tel quel : le tileset est
  abandonné (2026-12-02).
- L'erreur propagée est atténuée progressivement sur les contours (D-Q7) dans
  `distributeFloydSteinbergError` (`map-and-dither.ts:900`),
  `distributeAtkinsonError` (`:321`) et la boucle d'Ostromoukhov
  (`:748-773`). Les tramages ordonnés sautent le seuil sur un contour.

### D3 — Seuil de contraste du tramage

- La distance OKLab exposée par `getDistanceFn` (D-Q8).
- Un curseur « Seuil de contraste » : au-delà, le pixel est de moins en
  moins tramé, jusqu'à prendre la couleur la plus proche. Revu par D-Q19 :
  rampe plutôt que coupure nette, et les dix modes d'un coup, par la carte
  de D2, au lieu de Yliluoma 2 puis la diffusion d'erreur.
- ~~La borne d'erreur de ±64 devient réglable~~ : écarté par D-Q20.

## Écarté pour l'instant

- **Photos locales dans le banc** : sorties de D0 à la revue du 2026-12-01.
  À reprendre si les images générées ne suffisent pas à juger une tranche.
- **Diffusion orientée par le tenseur de structure** : coûteuse à mettre au
  point, bénéfice incertain à 160 × 200.
- **Rasters contre les dégradés verticaux** : le choix des encres par ligne
  garde déjà une continuité avec la ligne précédente et reporte l'erreur vers
  le bas (`src/libs/pixsaur-raster/preprocess-raster.ts:206-228`,
  `palette-selection.ts:56-130`). Gain marginal sur le code le plus délicat
  du dépôt.
- **Filtre Kuwahara** : la réduction à 160 × 200 efface déjà beaucoup de
  micro-texture. Le filtre bilatéral, écarté avec lui au cadrage, est repris
  par D-Q10.

## Annexe — bug possible, hors périmètre

En Mode R, choisir le tramage « none » ou une intensité 0 passe par le GPU
(`src/libs/pixsaur-mode-r/quantize-mode-r.ts:331`), qui appelle `quantize`
sans mode de tramage. Les valeurs par défaut y sont `bayer4x4` à 50 %
(`gpu-quantizer.ts:263-264`). Le rendu serait donc tramé. Non reproduit.
