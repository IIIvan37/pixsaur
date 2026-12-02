import { edgeStrengths, errorPassing, thresholdKept } from '../edge-strength'

const WIDTH = 6
const HEIGHT = 3

/** Packed RGB: `left` on columns 0-2, `right` on columns 3-5. */
function verticalStep(
  left: [number, number, number],
  right: [number, number, number]
): Float32Array {
  const source = new Float32Array(WIDTH * HEIGHT * 3)
  for (let i = 0; i < WIDTH * HEIGHT; i++) {
    const colour = i % WIDTH < WIDTH / 2 ? left : right
    source.set(colour, i * 3)
  }
  return source
}

function grey(level: number): [number, number, number] {
  return [level, level, level]
}

/** Strength of pixel (x, 1), the middle row. */
function at(strengths: Float32Array, x: number): number {
  return strengths[WIDTH + x]
}

describe('edgeStrengths', () => {
  it('is zero on a flat image', () => {
    const strengths = edgeStrengths(verticalStep(grey(90), grey(90)), WIDTH)

    expect(Array.from(strengths)).toEqual(Array(WIDTH * HEIGHT).fill(0))
  })

  it('is full on the dark side of a step of 64', () => {
    const strengths = edgeStrengths(verticalStep(grey(90), grey(154)), WIDTH)

    expect(at(strengths, 2)).toBe(1)
  })

  it('is full on the light side of a step of 64', () => {
    const strengths = edgeStrengths(verticalStep(grey(90), grey(154)), WIDTH)

    expect(at(strengths, 3)).toBe(1)
  })

  it('stays full past a step of 64', () => {
    const strengths = edgeStrengths(verticalStep(grey(0), grey(255)), WIDTH)

    expect(at(strengths, 2)).toBe(1)
  })

  it('is zero two pixels away from the step', () => {
    const strengths = edgeStrengths(verticalStep(grey(90), grey(154)), WIDTH)

    expect(at(strengths, 1)).toBe(0)
  })

  it('is zero on a step of 7, the grain a denoised image keeps', () => {
    const strengths = edgeStrengths(verticalStep(grey(90), grey(97)), WIDTH)

    expect(at(strengths, 2)).toBe(0)
  })

  it('grows from the grain to a step of 64: half strength at 36', () => {
    const strengths = edgeStrengths(verticalStep(grey(90), grey(126)), WIDTH)

    expect(at(strengths, 2)).toBe(0.5)
  })

  it('takes the strongest channel', () => {
    const strengths = edgeStrengths(
      verticalStep([90, 40, 40], [126, 40, 40]),
      WIDTH
    )

    expect(at(strengths, 2)).toBe(0.5)
  })

  it('counts a horizontal neighbour farther away when pixels are wide', () => {
    const strengths = edgeStrengths(verticalStep(grey(90), grey(134)), WIDTH, {
      horizontalSpacing: 2
    })

    expect(at(strengths, 2)).toBe(0.25)
  })
})

describe('errorPassing', () => {
  it('passes the whole error without contours', () => {
    expect(errorPassing(undefined, 0, 1)).toBe(1)
  })

  it('lets the stronger contour of the two pixels decide', () => {
    expect(errorPassing(new Float32Array([0.25, 0.5]), 0, 1)).toBe(0.5)
  })

  it('also holds back the error a contour pixel sends', () => {
    expect(errorPassing(new Float32Array([0.75, 0]), 0, 1)).toBe(0.25)
  })
})

describe('thresholdKept', () => {
  it('keeps the whole threshold without contours', () => {
    expect(thresholdKept(undefined, 0)).toBe(1)
  })

  it('shrinks the threshold with the contour', () => {
    expect(thresholdKept(new Float32Array([0, 0.25]), 1)).toBe(0.75)
  })
})
