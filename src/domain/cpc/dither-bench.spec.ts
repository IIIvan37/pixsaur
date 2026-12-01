import { benchImages } from '@/libs/pixsaur-color/src/map/bench/fixtures'
import { runBenchImage } from '@/libs/pixsaur-color/src/map/bench/run-bench'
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
      const report = runBenchImage(image, screen).map(
        ({ algorithm, output, measures }) =>
          `${algorithm} → ${fingerprint(output)} ` +
          Object.entries(measures)
            .map(([name, value]) => `${name}=${value}`)
            .join(' ')
      )

      expect(report).toMatchSnapshot()
    }
  )
})
