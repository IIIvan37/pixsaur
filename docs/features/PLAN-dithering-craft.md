# PLAN — Un tramage de graphiste

**Date** : 2026-12-01 · **Statut** : cadrage clos, D0 à D3 à livrer · **Branche** : `feat/dithering-craft`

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

- **Branche** : `feat/dithering-d1`, créée depuis `main` après le merge de
  la PR #354 (D0).
- **Cadrage clos** le 2026-12-01 (D-Q1 à D-Q9).
- **D0 livrée** le 2026-12-01 : le banc générique vit dans
  `src/libs/pixsaur-color/src/map/bench/`. Les faits CPC (tailles d'écran,
  palettes, seuil « loin ») lui arrivent en paramètres depuis
  `src/domain/cpc/dither-bench-screens.ts`. `src/domain/cpc/dither-bench.spec.ts`
  fige, pour 6 images × 2 modes × 11 algorithmes, une empreinte du rendu et
  trois mesures : pixels tramés, tramés sur contour (des deux côtés du
  contour), isolés, en un test par image et par écran. La spec est exclue de
  la passe Stryker (trop lente sous instrumentation). `pnpm bench:dither
  <label>` écrit les rendus dans `.bench/dither/<label>/` et une page qui
  compare tous les labels (`.bench/dither/index.html`). Le label `main` sert
  de référence avant D1.
- **Revue de D0 close** le 2026-12-01 (`code-review` puis `simplify`) :
  contour marqué des deux côtés, faits CPC passés en paramètres, disque en
  image propre, photos locales sorties de D0. PR #354 mergée le 2026-12-01.
- **Référence du banc** : `.bench/dither/main/`, générée sur le code de D0.
- **Rapports de session** : `docs/features/sessions/` (hors git).
- **Prochaine action** : D1 (ratio 2:1 en mode 0) sur `feat/dithering-d1`,
  outside-in avec `new-feature-hexa`.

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
  « Pixels larges » (D-Q6).
- Bayer : matrices 2 × 4, 4 × 8 et 8 × 16 (largeur × hauteur) en mode 0 ;
  `applyBayerDither` accepte une matrice rectangulaire.
- Diffusion (Floyd-Steinberg, Atkinson, Ostromoukhov) : poids horizontaux
  réduits par rapport aux poids verticaux en mode 0. Les poids exacts se
  règlent au banc.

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
- **Filtre Kuwahara ou bilatéral** : la réduction à 160 × 200 efface déjà
  beaucoup de micro-texture. À reprendre après D3, comme réglage d'image sur
  GPU, si le banc montre un besoin.

## Annexe — bug possible, hors périmètre

En Mode R, choisir le tramage « none » ou une intensité 0 passe par le GPU
(`src/libs/pixsaur-mode-r/quantize-mode-r.ts:331`), qui appelle `quantize`
sans mode de tramage. Les valeurs par défaut y sont `bayer4x4` à 50 %
(`gpu-quantizer.ts:263-264`). Le rendu serait donc tramé. Non reproduit.
