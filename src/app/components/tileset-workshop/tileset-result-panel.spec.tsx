import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createStore } from 'jotai'
import {
  selectedTileAtom,
  setTilesetGridAtom,
  setTilesetLayoutAtom,
  setTilesetMapOptionsAtom,
  setTilesetModeAtom,
  setTilesetOptionsAtom,
  setTilesetSheetAtom,
  setTilesetTargetAtom
} from '@/app/store/tileset/tileset'
import type { Sheet } from '@/libs/pixsaur-tileset'
import { renderWithProviders } from '@/test-utils'
import { TilesetResultPanel } from './tileset-result-panel'

const sink = vi.hoisted(() => ({ save: vi.fn(async () => true) }))

vi.mock('@/export/application/file-sink', () => ({
  resolveFileSink: () => sink
}))

/** Two solid 8 x 8 tiles, one white and one black. */
function sheetOfTwoTiles(): Sheet {
  const data = new Uint8ClampedArray(16 * 8 * 4)
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 16; x++) {
      const at = (y * 16 + x) * 4
      data[at] = x < 8 ? 255 : 0
      data[at + 1] = x < 8 ? 255 : 0
      data[at + 2] = x < 8 ? 255 : 0
      data[at + 3] = 255
    }
  }
  return { width: 16, height: 8, data }
}

/** Four solid 8 x 8 tiles, one per colour — more than mode 2 can hold. */
function sheetOfFourColours(): Sheet {
  const colours = [
    [0, 0, 0],
    [255, 255, 255],
    [255, 0, 0],
    [0, 255, 0]
  ]
  const width = 4 * 8
  const data = new Uint8ClampedArray(width * 8 * 4)
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < width; x++) {
      const at = (y * width + x) * 4
      const colour = colours[Math.floor(x / 8)]
      data[at] = colour[0]
      data[at + 1] = colour[1]
      data[at + 2] = colour[2]
      data[at + 3] = 255
    }
  }
  return { width, height: 8, data }
}

function storeWithSheet() {
  const store = createStore()
  store.set(setTilesetSheetAtom, sheetOfTwoTiles())
  return store
}

describe('TilesetResultPanel', () => {
  it('shows nothing while no sheet is imported', () => {
    const { container } = renderWithProviders(<TilesetResultPanel />)

    expect(container).toBeEmptyDOMElement()
  })

  it('counts the tiles the conversion kept apart', () => {
    renderWithProviders(<TilesetResultPanel />, { store: storeWithSheet() })

    expect(screen.getByLabelText(/Tuiles uniques/i)).toHaveTextContent('2 / 2')
  })

  // The sheet is drawn, not encoded: the preview is a canvas the workshop
  // paints, and nothing reads a PNG back (Q20).
  it('shows the converted sheet', () => {
    renderWithProviders(<TilesetResultPanel />, { store: storeWithSheet() })

    expect(
      screen.getByRole('img', { name: /Planche convertie/i })
    ).toBeVisible()
  })

  it('hands the PNG to the file sink when the user saves it', async () => {
    renderWithProviders(<TilesetResultPanel />, { store: storeWithSheet() })

    await userEvent.click(
      screen.getByRole('button', { name: /Enregistrer le PNG/i })
    )

    expect(sink.save).toHaveBeenCalledWith(expect.any(Blob), 'tileset.png')
  })

  it('hands one Tiled archive to the file sink when the user exports', async () => {
    renderWithProviders(<TilesetResultPanel />, { store: storeWithSheet() })

    await userEvent.click(
      screen.getByRole('button', { name: /Exporter pour Tiled/i })
    )

    // The archive is zipped asynchronously, after the click has settled.
    await waitFor(() =>
      expect(sink.save).toHaveBeenCalledWith(
        expect.any(Blob),
        'tileset-tiled.zip'
      )
    )
  })

  it('counts the tiles the map keeps against its budget', () => {
    const store = storeWithSheet()
    store.set(setTilesetLayoutAtom, 'map')

    renderWithProviders(<TilesetResultPanel />, { store })

    expect(screen.getByLabelText(/Tuiles de la map/i)).toHaveTextContent(
      '2 / 256'
    )
  })

  it('warns when the map keeps more tiles than its budget', () => {
    const store = storeWithSheet()
    store.set(setTilesetLayoutAtom, 'map')
    store.set(setTilesetMapOptionsAtom, { budget: 1 })

    renderWithProviders(<TilesetResultPanel />, { store })

    expect(screen.getByRole('alert')).toHaveTextContent(/budget/i)
  })

  it('counts no map while the source is a sheet', () => {
    renderWithProviders(<TilesetResultPanel />, { store: storeWithSheet() })

    expect(screen.queryByLabelText(/Tuiles de la map/i)).toBeNull()
  })

  it('says so when the grid fits no whole tile', () => {
    const store = storeWithSheet()
    store.set(setTilesetGridAtom, { tileWidth: 64, tileHeight: 64 })

    renderWithProviders(<TilesetResultPanel />, { store })

    expect(screen.getByRole('alert')).toHaveTextContent(/grille déclarée/i)
  })

  it('says so when the destination tile is emptied', () => {
    const store = storeWithSheet()
    store.set(setTilesetTargetAtom, { tileWidth: 0 })

    renderWithProviders(<TilesetResultPanel />, { store })

    expect(screen.getByRole('alert')).toHaveTextContent(/au moins un pixel/i)
  })

  it('says so when the frozen palette is wider than the mode', () => {
    const store = storeWithSheet()
    store.set(setTilesetModeAtom, 2)
    store.set(setTilesetOptionsAtom, {
      transparency: 'flatten',
      palette: [
        [0, 0, 0],
        [255, 255, 255],
        [255, 0, 0]
      ]
    })

    renderWithProviders(<TilesetResultPanel />, { store })

    expect(screen.getByRole('alert')).toHaveTextContent(/palette gelée/i)
  })

  it('reports no collision on a sheet the palette says exactly', () => {
    renderWithProviders(<TilesetResultPanel />, { store: storeWithSheet() })

    expect(screen.getByText(/Aucune tuile ne perd de couleur/i)).toBeVisible()
  })

  it('aims the retouching at the tile a collision names', async () => {
    const store = createStore()
    store.set(setTilesetSheetAtom, sheetOfFourColours())
    store.set(setTilesetModeAtom, 2)
    renderWithProviders(<TilesetResultPanel />, { store })
    const worst = screen.getAllByRole('button', { name: /^Tuile \d/ })[0]
    const named = Number(worst.textContent?.match(/\d+/)?.[0])

    await userEvent.click(worst)

    expect(store.get(selectedTileAtom)).toBe(named)
  })
})
