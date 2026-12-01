import { runDitherBench } from './run-bench'

/** FNV-1a: a short, stable fingerprint of a rendered image. */
function fingerprint(bytes: Uint8ClampedArray): string {
  let hash = 0x811c9dc5
  for (const byte of bytes) {
    hash ^= byte
    hash = Math.imul(hash, 0x01000193)
  }
  return (hash >>> 0).toString(16).padStart(8, '0')
}

// A rendering change fails here on purpose. Look at it with
// `pnpm bench:dither`, then accept it with `pnpm test -- -u`: the snapshot
// diff shows how each measure moved.
describe('dithering bench', () => {
  it('renders every bench image as recorded', () => {
    const report = runDitherBench().map(
      ({ image, mode, algorithm, output, ...measures }) =>
        `${image.name} · mode ${mode} · ${algorithm} → ${fingerprint(output)} ` +
        `dithered=${measures.dithered} onEdges=${measures.ditheredOnEdges} ` +
        `isolated=${measures.isolated}`
    )

    expect(report).toMatchSnapshot()
  })
})
