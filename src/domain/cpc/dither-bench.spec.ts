import {
  type BenchImage,
  benchImages
} from '@/libs/pixsaur-color/src/map/bench/fixtures'
import {
  type BenchScreen,
  type BenchSettings,
  runBenchImage
} from '@/libs/pixsaur-color/src/map/bench/run-bench'
import { DITHER_BENCH_SCREENS } from './dither-bench-screens'

/** FNV-1a: a short, stable fingerprint of a rendered image. */
function fingerprint(bytes: Uint8ClampedArray): string {
  let hash = 0x811c9dc5
  for (const byte of bytes) {
    hash ^= byte
    hash = Math.imul(hash, 0x01000193)
  }
  return (hash >>> 0).toString(16).padStart(8, '0')
}

/** One line per algorithm: the image fingerprint, then every measure. */
function report(
  image: BenchImage,
  screen: BenchScreen,
  settings?: BenchSettings
): string[] {
  return runBenchImage(image, screen, settings).map(
    ({ algorithm, output, measures }) =>
      `${algorithm} → ${fingerprint(output)} ` +
      Object.entries(measures)
        .map(([name, value]) => `${name}=${value}`)
        .join(' ')
  )
}

const cases = DITHER_BENCH_SCREENS.flatMap((screen) =>
  benchImages(screen.width, screen.height).map((image) => ({
    name: `${image.name} · ${screen.name}`,
    image,
    screen
  }))
)

// A rendering change fails here on purpose. Look at it with
// `pnpm bench:dither`, then accept it with `pnpm test -- -u`: the snapshot
// diff shows how each measure moved. One test per image and screen names the
// image that moved. A Plus screen picks its palette among 4096 colours: up to
// 15 s on a mode 1 image, hence a timeout of its own.
const PLUS_PALETTE_TIMEOUT = 60_000

describe('dithering bench', () => {
  it.each(cases)(
    'renders $name as recorded',
    { timeout: PLUS_PALETTE_TIMEOUT },
    ({ image, screen }) => {
      expect(report(image, screen)).toMatchSnapshot()
    }
  )
})

// The D4 target: the classic blue gradient in mode 0, without grey.
describe('dithering bench — keep the hue', () => {
  const target = cases.find(
    ({ name }) => name === 'gradient-vertical · classic mode 0'
  )!

  it('renders the D4 target as recorded', () => {
    expect(
      report(target.image, target.screen, { keepHue: true })
    ).toMatchSnapshot()
  })
})

// The D2 target: a diagonal contour in classic mode 0, left undithered.
describe('dithering bench — edge attenuation', () => {
  const target = cases.find(({ name }) => name === 'diagonal · classic mode 0')!
  const plus = cases.find(({ name }) => name === 'diagonal · plus mode 0')!

  it('renders the D2 target as recorded', () => {
    expect(
      report(target.image, target.screen, { edgeAttenuation: 1 })
    ).toMatchSnapshot()
  })

  it(
    'renders the D2 target on the Plus as recorded',
    { timeout: PLUS_PALETTE_TIMEOUT },
    () => {
      expect(
        report(plus.image, plus.screen, { edgeAttenuation: 1 })
      ).toMatchSnapshot()
    }
  )
})

// The D3 target: shapes whose two closest colours are far apart, rendered
// with the settings of a new project.
describe('dithering bench — contrast threshold', () => {
  const newProject: BenchSettings = {
    keepHue: true,
    edgeAttenuation: 0.5,
    contrastThreshold: 0.3
  }
  const target = cases.find(({ name }) => name === 'shapes · classic mode 0')!
  const plus = cases.find(({ name }) => name === 'shapes · plus mode 0')!

  it('renders the D3 target as recorded', () => {
    expect(report(target.image, target.screen, newProject)).toMatchSnapshot()
  })

  it(
    'renders the D3 target on the Plus as recorded',
    { timeout: PLUS_PALETTE_TIMEOUT },
    () => {
      expect(report(plus.image, plus.screen, newProject)).toMatchSnapshot()
    }
  )
})
