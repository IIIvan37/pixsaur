/**
 * Renders the dithering bench to PNG files and one comparison page.
 *
 *   pnpm bench:dither <label>     e.g. `main`, then `d1-wide-pixels`
 *   pnpm bench:dither <label> keep-hue   with the keep-the-hue rule (D4)
 *
 * Each label keeps its own folder under `.bench/dither/`; the page shows
 * every label side by side, so run it once before a change and once after.
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { crc32, deflateSync } from 'node:zlib'
import { runnerImport } from 'vite'
import type * as Screens from '../src/domain/cpc/dither-bench-screens'
import type * as Fixtures from '../src/libs/pixsaur-color/src/map/bench/fixtures'
import type * as Bench from '../src/libs/pixsaur-color/src/map/bench/run-bench'

// Through Vite, not a plain import: the logger reads `import.meta.env`.
const load = async <T>(path: string) =>
  (
    await runnerImport<T>(path, {
      configFile: false,
      logLevel: 'error',
      resolve: { alias: { '@': resolve('src') } }
    })
  ).module
const bench = await load<typeof Bench>(
  '/src/libs/pixsaur-color/src/map/bench/run-bench.ts'
)
const { benchImages } = await load<typeof Fixtures>(
  '/src/libs/pixsaur-color/src/map/bench/fixtures.ts'
)
const { DITHER_BENCH_SCREENS } = await load<typeof Screens>(
  '/src/domain/cpc/dither-bench-screens.ts'
)

const ROOT = '.bench/dither'

function chunk(type: string, data: Buffer): Buffer {
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body))
  return Buffer.concat([length, body, crc])
}

interface Rgba {
  data: Uint8ClampedArray
  width: number
  height: number
}

function png({ data: rgba, width, height }: Rgba): Buffer {
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header[8] = 8 // bit depth
  header[9] = 6 // RGBA
  const line = width * 4
  const stride = line + 1 // each row starts with its filter byte
  const rows = Buffer.alloc(stride * height)
  for (let y = 0; y < height; y++) {
    rows[y * stride] = 0 // no filter
    Buffer.from(rgba.buffer, y * line, line).copy(rows, y * stride + 1)
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(rows)),
    chunk('IEND', Buffer.alloc(0))
  ])
}

interface Entry {
  key: string
  /** The source image file, shared by every algorithm. */
  source: string
  image: string
  screen: string
  algorithm: string
  width: number
  height: number
  scaleX: number
  scaleY: number
  measures: Bench.BenchMeasures
}

const fileName = (name: string) => name.replace(/\W+/g, '-')

function render(label: string, settings: Bench.BenchSettings): void {
  const dir = join(ROOT, label)
  mkdirSync(dir, { recursive: true })
  const entries: Entry[] = []
  const sources = new Set<string>()
  const runs = DITHER_BENCH_SCREENS.flatMap((screen) =>
    benchImages(screen.width, screen.height).flatMap((image) =>
      bench.runBenchImage(image, screen, settings)
    )
  )
  for (const run of runs) {
    const { image, screen, algorithm } = run
    const prefix = `${image.name}-${fileName(screen.name)}`
    const key = `${prefix}-${algorithm}`
    const source = `${prefix}-source`
    writeFileSync(join(dir, `${key}.png`), png({ ...image, data: run.output }))
    if (!sources.has(source)) {
      sources.add(source)
      writeFileSync(join(dir, `${source}.png`), png(image))
    }
    entries.push({
      key,
      source,
      image: image.name,
      screen: screen.name,
      algorithm,
      width: image.width,
      height: image.height,
      scaleX: screen.scaleX,
      scaleY: screen.scaleY,
      measures: run.measures
    })
  }
  writeFileSync(join(dir, 'runs.json'), JSON.stringify(entries, null, 2))
}

/** Twice the CPC pixel aspect, so mode 0 pixels show twice as wide as tall. */
const ZOOM = 2

function page(): string {
  const labels = readdirSync(ROOT, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort()
  const runs = new Map(
    labels.map((label) => [
      label,
      JSON.parse(
        readFileSync(join(ROOT, label, 'runs.json'), 'utf8')
      ) as Entry[]
    ])
  )
  const first = runs.get(labels[0]) ?? []
  const img = (src: string, entry: Entry) => {
    const width = entry.width * entry.scaleX * ZOOM
    const height = entry.height * entry.scaleY * ZOOM
    return `<img src="${src}" width="${width}" height="${height}">`
  }
  const rows = first.map((entry) => {
    const cells = labels.map((label) => {
      const run = runs.get(label)?.find((other) => other.key === entry.key)
      if (!run) return '<td>—</td>'
      const measures = Object.entries(run.measures)
        .map(([name, value]) => `${name} ${value}`)
        .join(' · ')
      return `<td>${img(`${label}/${run.key}.png`, run)}<p>${measures}</p></td>`
    })
    const source = img(`${labels[0]}/${entry.source}.png`, entry)
    return `<tr data-search="${entry.image} ${entry.screen} ${entry.algorithm}"><th>${entry.image}<br>${entry.screen}<br>${entry.algorithm}</th><td>${source}</td>${cells.join('')}</tr>`
  })
  return `<!doctype html><meta charset="utf-8"><title>Banc de tramage</title>
<style>
body{font:14px system-ui;background:#222;color:#ddd}
img{image-rendering:pixelated;display:block}
td,th{padding:6px;vertical-align:top;text-align:left}
p{margin:4px 0 0}
</style>
<p>Filtre : <input id="q" placeholder="skin, mode 0, bayer…"></p>
<table><tr><th></th><th>source</th>${labels.map((label) => `<th>${label}</th>`).join('')}</tr>${rows.join('')}</table>
<script>
q.oninput = () => {
  const words = q.value.toLowerCase().split(/[ ,]+/).filter(Boolean)
  for (const row of document.querySelectorAll('tr[data-search]')) {
    const text = row.dataset.search.toLowerCase()
    row.hidden = !words.every((word) => text.includes(word))
  }
}
</script>`
}

/**
 * `keep-hue` turns D4 on, `edges=<0..1>` sets the D2 attenuation,
 * `contrast=<0..1>` the D3 threshold.
 */
function parseSettings(flags: string[]): Bench.BenchSettings | null {
  const settings: Bench.BenchSettings = {}
  for (const flag of flags) {
    const edges = /^edges=(0(\.\d+)?|1(\.0+)?)$/.exec(flag)
    const contrast = /^contrast=(0(\.\d+)?|1(\.0+)?)$/.exec(flag)
    if (flag === 'keep-hue') settings.keepHue = true
    else if (edges) settings.edgeAttenuation = Number(edges[1])
    else if (contrast) settings.contrastThreshold = Number(contrast[1])
    else return null
  }
  return settings
}

const [label, ...flags] = process.argv.slice(2)
const settings = parseSettings(flags)
if (!label || !/^[\w-]+$/.test(label) || !settings) {
  process.stderr.write(
    'Usage: pnpm bench:dither <label> [keep-hue] [edges=<0..1>] [contrast=<0..1>]  (label: letters, digits, - and _)\n'
  )
  process.exit(1)
}
render(label, settings)
writeFileSync(join(ROOT, 'index.html'), page())
process.stdout.write(
  `${join(ROOT, label)} written; open ${join(ROOT, 'index.html')}\n`
)
