/**
 * Renders the dithering bench to PNG files and one comparison page.
 *
 *   pnpm bench:dither <label>     e.g. `main`, then `d1-wide-pixels`
 *
 * Each label keeps its own folder under `.bench/dither/`; the page shows
 * every label side by side, so run it once before a change and once after.
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { crc32, deflateSync } from 'node:zlib'
import { runnerImport } from 'vite'
import type * as Bench from '../src/libs/pixsaur-color/src/map/bench/run-bench'

// Through Vite, not a plain import: the logger reads `import.meta.env`.
const { module: bench } = await runnerImport<typeof Bench>(
  '/src/libs/pixsaur-color/src/map/bench/run-bench.ts',
  {
    configFile: false,
    logLevel: 'error',
    resolve: { alias: { '@': resolve('src') } }
  }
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

function png(rgba: Uint8ClampedArray, width: number, height: number): Buffer {
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header[8] = 8 // bit depth
  header[9] = 6 // RGBA
  const rows = Buffer.alloc((width * 4 + 1) * height)
  for (let y = 0; y < height; y++) {
    rows[y * (width * 4 + 1)] = 0 // no filter
    Buffer.from(rgba.buffer, y * width * 4, width * 4).copy(
      rows,
      y * (width * 4 + 1) + 1
    )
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
  image: string
  mode: number
  algorithm: string
  width: number
  height: number
  dithered: number
  ditheredOnEdges: number
  isolated: number
}

function render(label: string): void {
  const dir = join(ROOT, label)
  mkdirSync(dir, { recursive: true })
  const entries: Entry[] = []
  for (const run of bench.runDitherBench()) {
    const { image, mode, algorithm } = run
    const key = `${image.name}-m${mode}-${algorithm}`
    writeFileSync(
      join(dir, `${key}.png`),
      png(run.output, image.width, image.height)
    )
    const source = `${image.name}-m${mode}-source.png`
    writeFileSync(join(dir, source), png(image.data, image.width, image.height))
    entries.push({
      key,
      image: image.name,
      mode,
      algorithm,
      width: image.width,
      height: image.height,
      dithered: run.dithered,
      ditheredOnEdges: run.ditheredOnEdges,
      isolated: run.isolated
    })
  }
  writeFileSync(join(dir, 'runs.json'), JSON.stringify(entries, null, 2))
}

/** Mode 0 pixels are twice as wide as tall: show them at the CPC's aspect. */
const scaleOf = (mode: number) => (mode === 0 ? [4, 2] : [2, 2])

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
    const [sx, sy] = scaleOf(entry.mode)
    return `<img src="${src}" width="${entry.width * sx}" height="${entry.height * sy}">`
  }
  const rows = first.map((entry) => {
    const cells = labels.map((label) => {
      const run = runs.get(label)?.find((other) => other.key === entry.key)
      if (!run) return '<td>—</td>'
      return `<td>${img(`${label}/${run.key}.png`, run)}<p>tramés ${run.dithered} · sur contours ${run.ditheredOnEdges} · isolés ${run.isolated}</p></td>`
    })
    const source = img(
      `${labels[0]}/${entry.image}-m${entry.mode}-source.png`,
      entry
    )
    return `<tr data-image="${entry.image}" data-mode="${entry.mode}" data-algorithm="${entry.algorithm}"><th>${entry.image}<br>mode ${entry.mode}<br>${entry.algorithm}</th><td>${source}</td>${cells.join('')}</tr>`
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
  for (const row of document.querySelectorAll('tr[data-image]')) {
    const text = (row.dataset.image + ' mode ' + row.dataset.mode + ' ' + row.dataset.algorithm).toLowerCase()
    row.hidden = !words.every((word) => text.includes(word))
  }
}
</script>`
}

const label = process.argv[2]
if (!label || !/^[\w-]+$/.test(label)) {
  process.stderr.write(
    'Usage: pnpm bench:dither <label>  (letters, digits, - and _)\n'
  )
  process.exit(1)
}
render(label)
writeFileSync(join(ROOT, 'index.html'), page())
process.stdout.write(
  `${join(ROOT, label)} written; open ${join(ROOT, 'index.html')}\n`
)
