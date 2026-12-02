import { denoiseBilateral } from './bilateral'

type Rgb = [number, number, number]

/** An RGBA image painted pixel by pixel, alpha 255. */
function image(
  width: number,
  height: number,
  paint: (x: number, y: number) => Rgb
): Uint8ClampedArray {
  const data = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const at = (y * width + x) * 4
      data.set([...paint(x, y), 255], at)
    }
  }
  return data
}

function redChannel(data: Uint8ClampedArray): number[] {
  return Array.from(data.filter((_, i) => i % 4 === 0))
}

describe('denoiseBilateral', () => {
  it('smooths the grain of a flat area', () => {
    // A grey with a ±6 checkerboard grain: the bench's photo grain.
    const grain = (x: number, y: number): Rgb => {
      const v = (x + y) % 2 === 0 ? 106 : 94
      return [v, v, v]
    }
    const out = denoiseBilateral(image(8, 8, grain), 8, 8)
    const worst = Math.max(...redChannel(out).map((v) => Math.abs(v - 100)))
    expect(worst).toBeLessThanOrEqual(2)
  })

  it('keeps a sharp contour sharp', () => {
    const step = (x: number): Rgb => (x < 4 ? [30, 30, 30] : [220, 220, 220])
    const out = denoiseBilateral(image(8, 4, step), 8, 4)
    expect(redChannel(out)).toEqual(redChannel(image(8, 4, step)))
  })

  it('keeps a one-pixel line, which a median would erase', () => {
    const line = (x: number): Rgb =>
      x === 4 ? [250, 250, 230] : [120, 140, 100]
    const out = denoiseBilateral(image(9, 5, line), 9, 5)
    expect(redChannel(out)).toEqual(redChannel(image(9, 5, line)))
  })

  it('keeps the alpha channel', () => {
    const input = image(3, 3, () => [80, 80, 80])
    input[4 * 4 + 3] = 0
    const alpha = denoiseBilateral(input, 3, 3).filter((_, i) => i % 4 === 3)
    expect(Array.from(alpha)).toEqual([
      255, 255, 255, 255, 0, 255, 255, 255, 255
    ])
  })

  it('leaves its input untouched', () => {
    const grain = (x: number): Rgb =>
      x % 2 === 0 ? [106, 106, 106] : [94, 94, 94]
    const input = image(4, 4, grain)
    denoiseBilateral(input, 4, 4)
    expect(input).toEqual(image(4, 4, grain))
  })

  it('smooths a grain across the row less when horizontal neighbours sit twice as far', () => {
    // Columns alternate 106 / 94: only horizontal neighbours carry the grain.
    const columns = (x: number): Rgb =>
      x % 2 === 0 ? [106, 106, 106] : [94, 94, 94]
    const input = image(9, 5, columns)
    const centre = (2 * 9 + 4) * 4
    const gap = (out: Uint8ClampedArray) => Math.abs(out[centre] - 100)

    const square = gap(denoiseBilateral(input, 9, 5))
    const wide = gap(denoiseBilateral(input, 9, 5, { horizontalSpacing: 2 }))

    expect(wide).toBeGreaterThan(square)
  })
})
