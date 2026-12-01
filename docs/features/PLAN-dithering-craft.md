# PLAN — Un tramage de graphiste

**Date** : 2026-12-01 · **Statut** : cadrage clos, D0 et D1 livrées, D1b à D3 à livrer · **Branches** : une par tranche, `feat/dithering-d<n>`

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

- **Cadrage clos** le 2026-12-01 (D-Q1 à D-Q9) ; D-Q10 à D-Q12 ajoutées au
  premier jugement de D1, le même jour.
- **D0 livrée** par la PR #354 : banc générique dans
  `src/libs/pixsaur-color/src/map/bench/`, faits CPC dans
  `src/domain/cpc/dither-bench-screens.ts`, spec
  `src/domain/cpc/dither-bench.spec.ts` (une empreinte et trois mesures par
  image, écran et algorithme ; exclue de Stryker). `pnpm bench:dither <label>`
  écrit `.bench/dither/<label>/` et la page `.bench/dither/index.html`.
- **D1 codée**, sur la branche `feat/dithering-d1`, pas encore commitée :
  `widePixels` dans `DitheringConfig` (actif par défaut, inactif pour une
  session ancienne), transmis par `ditherImage` en mode 0 seulement
  (`hasWidePixels`). Cœur : `src/libs/pixsaur-color/src/map/wide-pixels.ts`
  — Bayer n × 2n, poids horizontaux × 0,5 renormalisés (Floyd-Steinberg,
  Atkinson, Ostromoukhov). Raster forcé à `false` ; interrupteur « Pixels
  larges » caché en raster, EGX et Mode R. D1 ne dépend pas du matériel.
- **Banc revu avec D1** (même branche, commit à part prévu) :
  - sources passées par `denoiseBilateral`
    (`src/libs/pixsaur-color/src/filter/bilateral.ts`, 5 × 5, σ spatial 1,
    σ couleur 25, 5 tests) — D-Q10 ;
  - quatre écrans, classique et Plus en modes 0 et 1 (D-Q11) ;
    `BenchScreen.paletteFor` choisit la palette de chaque image comme
    l'application (`createQuantizer`, `euclidean`, `exhaustive-contrast`) ;
  - seuil « loin » unique (`4 × 128²`) : `isolated` vaut 0 sur le Plus ;
  - délai de 60 s pour la spec (un test Plus mode 1 prend jusqu'à 15 s).
- **Rendus** : `.bench/dither/main/` (code D1 avec `widePixels: false`,
  vérifié identique à `main`) et `.bench/dither/d1/`, sur le banc revu.
  Classique mode 0, pixels isolés `main` → `d1` : Bayer 4×4 838 → 252,
  Floyd-Steinberg 11 694 → 6 566.
- **Limites connues du rendu** (hors D1) : gris au milieu du dégradé bleu du
  classique (palette, D4) ; fond du disque cyan et rose en classique mode 1
  (stratégie `exhaustive-contrast`).
- **Jugement au banc jugé difficile** par l'utilisateur (images
  synthétiques). Jugement proposé dans l'app : `pnpm dev`, une vraie photo en
  mode 0, Bayer 4×4 puis Floyd-Steinberg, interrupteur « Pixels larges »
  actif puis inactif, en classique puis en Plus.
- **D1 validée** par l'utilisateur dans l'app (facteur 0,5 et matrice
  Bayer gardés) ; `code-review` faite, corrections appliquées, suites notées
  dans la section D1.
- **D1 mergée** par la PR #355 (D1, puis filtre et banc).
- **Raster corrigé** sur `fix/raster-keeps-dithering-settings` : activer le
  raster garde `widePixels` et les corrections (D-Q6), et remplace aussi
  Ostromoukhov par Bayer 2×2.
- **Prochaine action** : D1b, débruitage dans le pipeline (voir la tranche).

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
  matrice carrée. `cpcPixelAspect` existe (`src/domain/cpc/mode-config.ts:155`)
  mais seul le tileset s'en sert.
- **Contours** : le tileset saute déjà le tramage sur un masque binaire de
  contours (`src/libs/pixsaur-tileset/src/edge-mask.ts:20`, utilisé à
  `convert-tileset.ts:488`). Le Sobel de l'atelier image est un réglage
  d'image appliqué avant le crop (`src/app/store/image/image.ts:67`) : il ne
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
  `mapAndDither`. Le chemin raster masque déjà la diffusion d'erreur. EGX,
  Mode R et le tileset gardent leurs propres tramages et restent hors
  périmètre.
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
  - avec le seuil « loin » unique, `isolated` vaut 0 sur le Plus : la mesure
    de D3 n'y dit rien. Seuil à revoir en D3 ;
  - le banc reprend le chemin CPU (`cpu-processor.ts`) ; l'app en `auto`
    passe par le GPU, sa palette peut différer ;
  - `{ scaleX, scaleY }` est déclaré en ligne dans `hasWidePixels` et
    `DitherImageInput.modeConfig`, à côté du `{ x, y }` de `cpcPixelAspect` ;
  - la liste des tramages qui tiennent compte de `widePixels` vit à trois
    endroits : `WIDE_PIXEL_MODES`, `bayerMatrix`, `DITHER_MODES`.

### D1b — Débruitage avant la quantification

- Le filtre bilatéral (D-Q10) devient une étape du pipeline, entre `smooth`
  et `quantize`, derrière un réglage. Valeur par défaut et éventuel curseur
  d'intensité à trancher au début de la tranche, comme D-Q6.
- Le filtre lui-même est livré avec D1, pour le banc. Il y est appliqué dans
  les fixtures (`fixtures.ts`) : le passer dans `runBenchImage` pour comparer
  avec et sans débruitage.

### D4 — Garder la teinte (après D1b)

- Une couleur saturée ne se trame pas avec une couleur neutre (gris, blanc,
  noir) quand deux couleurs de sa teinte l'encadrent. Cible du banc : le
  dégradé bleu du classique, mode 0, sans gris.
- À cadrer au début de la tranche : règle dans le choix du couple à tramer,
  ou pénalité de chroma dans la distance.

### D2 — Atténuation sur les contours

- Une magnitude de gradient (Sobel) pure dans `pixsaur-color`, calculée sur
  l'image réduite.
- Le masque binaire du tileset passe sur cette fonction, pour une seule
  implémentation.
- L'erreur propagée est atténuée progressivement sur les contours (D-Q7) dans
  `distributeFloydSteinbergError` (`map-and-dither.ts:900`),
  `distributeAtkinsonError` (`:321`) et la boucle d'Ostromoukhov
  (`:748-773`). Les tramages ordonnés sautent le seuil sur un contour.

### D3 — Seuil de contraste du tramage

- La distance OKLab exposée par `getDistanceFn` (D-Q8).
- Un curseur « Seuil de contraste » : au-delà, le pixel prend la couleur la
  plus proche, sans tramage. Premier branchement dans Yliluoma2, puis la
  diffusion d'erreur.
- La borne d'erreur de ±64 devient réglable, si le banc montre que ça aide.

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
