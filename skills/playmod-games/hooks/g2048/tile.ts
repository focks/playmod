import { SIZE } from './game'

// Rows the pane spends on everything but the board: score, messages, the two
// rows of buttons, the hint line and the gaps between them.
const CHROME_ROWS = 10
// A terminal cell is about twice as tall as it is wide, so a tile twice as
// many columns wide as it is rows tall looks square, and so does the board.
const CELL_ASPECT = 2
const MIN_TILE_ROWS = 3
// One blank column on each side of a number drawn in a tile.
const MARGIN = 2

/** The board's frame and the space between tiles: one row, or two columns. */
export const TILE_GAP = { rows: 1, columns: CELL_ASPECT } as const

export type TileSize = { width: number; height: number }

/** The largest square tile that lets the 4x4 board, frame and gaps fit the pane's body. */
export const tileSize = (bodyColumns: number, bodyRows: number): TileSize => {
  const spareRows = (SIZE + 1) * TILE_GAP.rows
  const spareColumns = (SIZE + 1) * TILE_GAP.columns
  const byRows = Math.floor((bodyRows - CHROME_ROWS - spareRows) / SIZE)
  const byColumns = Math.floor((bodyColumns - spareColumns) / (SIZE * CELL_ASPECT))
  const height = Math.max(MIN_TILE_ROWS, Math.min(byRows, byColumns))
  return { width: height * CELL_ASPECT, height }
}

/** Columns the whole board takes: four tiles, the gaps between them and its frame. */
export const boardWidth = (tile: TileSize): number =>
  SIZE * tile.width + (SIZE + 1) * TILE_GAP.columns

type Font = {
  rows: number
  digitWidth: number
  glyph: (digit: number) => readonly string[]
}

// Five rows tall: each digit a 3x5 dot pattern, each dot two columns of block.
const DOTS: readonly (readonly string[])[] = [
  ['###', '#.#', '#.#', '#.#', '###'],
  ['.#.', '##.', '.#.', '.#.', '###'],
  ['###', '..#', '###', '#..', '###'],
  ['###', '..#', '###', '..#', '###'],
  ['#.#', '#.#', '###', '..#', '..#'],
  ['###', '#..', '###', '..#', '###'],
  ['###', '#..', '###', '#.#', '###'],
  ['###', '..#', '..#', '..#', '..#'],
  ['###', '#.#', '###', '#.#', '###'],
  ['###', '#.#', '###', '..#', '###'],
]
const LARGE: Font = {
  rows: 5,
  digitWidth: 6,
  glyph: digit =>
    (DOTS[digit] ?? []).map(row =>
      row
        .split('')
        .map(dot => (dot === '#' ? '██' : '  '))
        .join(''),
    ),
}

// Three rows tall, drawn in heavy box lines.
const LINES: readonly (readonly string[])[] = [
  ['┏━┓', '┃ ┃', '┗━┛'],
  [' ╻ ', ' ┃ ', ' ╹ '],
  ['╺━┓', '┏━┛', '┗━╸'],
  ['╺━┓', ' ━┫', '╺━┛'],
  ['╻ ╻', '┗━┫', '  ╹'],
  ['┏━╸', '┗━┓', '╺━┛'],
  ['┏━╸', '┣━┓', '┗━┛'],
  ['╺━┓', '  ┃', '  ╹'],
  ['┏━┓', '┣━┫', '┗━┛'],
  ['┏━┓', '┗━┫', '╺━┛'],
]
const SMALL: Font = { rows: 3, digitWidth: 3, glyph: digit => LINES[digit] ?? [] }

// Largest first: a tile shows its number in the largest font it has room for.
const FONTS: readonly Font[] = [LARGE, SMALL]

const draw = (digits: readonly number[], font: Font, gap: string): string[] =>
  Array.from({ length: font.rows }, (_, row) =>
    digits.map(digit => font.glyph(digit)[row] ?? '').join(gap),
  )

/**
 * The value drawn in the largest font that fits inside the tile's margin, a
 * blank column between digits when that fits too; null when no font fits,
 * and the tile then shows the number as plain text.
 */
export const numberArt = (value: number, tile: TileSize): readonly string[] | null => {
  const digits = String(value).split('').map(Number)
  const columns = tile.width - MARGIN
  const rows = tile.height
  for (const font of FONTS) {
    const tight = digits.length * font.digitWidth
    if (font.rows > rows || tight > columns) {
      continue
    }
    return draw(digits, font, tight + digits.length - 1 <= columns ? ' ' : '')
  }
  return null
}

// The colors of the original 2048: the board, each tile's fill, and its number.
export const BOARD_COLOR = '#bbada0'
const DARK_NUMBER = '#776e65'
const LIGHT_NUMBER = '#f9f6f2'

const TILE_COLORS: Record<number, { bg: string; fg: string }> = {
  0: { bg: '#cdc1b4', fg: '#cdc1b4' },
  2: { bg: '#eee4da', fg: DARK_NUMBER },
  4: { bg: '#ede0c8', fg: DARK_NUMBER },
  8: { bg: '#f2b179', fg: LIGHT_NUMBER },
  16: { bg: '#f59563', fg: LIGHT_NUMBER },
  32: { bg: '#f67c5f', fg: LIGHT_NUMBER },
  64: { bg: '#f65e3b', fg: LIGHT_NUMBER },
  128: { bg: '#edcf72', fg: LIGHT_NUMBER },
  256: { bg: '#edcc61', fg: LIGHT_NUMBER },
  512: { bg: '#edc850', fg: LIGHT_NUMBER },
  1024: { bg: '#edc53f', fg: LIGHT_NUMBER },
  2048: { bg: '#edc22e', fg: LIGHT_NUMBER },
}
const BEYOND_2048 = { bg: '#3c3a32', fg: LIGHT_NUMBER }

export const tileColor = (value: number): { bg: string; fg: string } =>
  TILE_COLORS[value] ?? BEYOND_2048
