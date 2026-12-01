import type { Mark, TicTacToe } from '../../types'

export const BOARD_COLOR = '#8d7f71'
export const CELL_BG = '#f5f0e6'
export const CURSOR_BG = '#f6d365'
export const LINE_BG = '#b8e994'
export const X_COLOR = '#e74c3c'
export const O_COLOR = '#3498db'

const SIDE = 3
// Thin line, one column or row, between cells.
export const LINE = 1
// Rows the pane spends outside the board: title, status, the three keypad
// rows, the two control rows and the four gaps between those blocks.
export const CHROME_ROWS = 11
// A mark keeps one blank column on each side of its cell.
const MARGIN = 2
// The frame around the board, like the 2048 board's: two columns, one row.
export const FRAME = { columns: 2, rows: 1 } as const
// The largest cell height: 14 by 6 cells already draw the large marks, and a
// bigger board only crowds the pane.
export const MAX_CELL_HEIGHT = 6

export type Size = { width: number; height: number }

/** Cell width for height k: even, with a blank column each side of a 2-column-dot mark. */
export const cellWidth = (k: number): number => 2 * k + MARGIN

/** Columns the board takes: three cells, the two lines between them and the frame. */
export const boardWidth = (k: number): number =>
  SIDE * cellWidth(k) + (SIDE - 1) * LINE + 2 * FRAME.columns

/** Rows the board takes: three cells, the two lines between them and the frame. */
export const boardHeight = (k: number): number => SIDE * k + (SIDE - 1) * LINE + 2 * FRAME.rows

/** The largest cell height, from 1 up to MAX_CELL_HEIGHT, whose board fits the pane body. */
export function cellHeight(bodyColumns: number, bodyRows: number): number {
  const byRows = Math.floor((bodyRows - CHROME_ROWS - boardHeight(0)) / SIDE)
  const byColumns = Math.floor((bodyColumns - boardWidth(0)) / (SIDE * 2))
  return Math.max(1, Math.min(MAX_CELL_HEIGHT, byRows, byColumns))
}

// Each dot is two columns of block, so a dot is about as tall as it is wide.
const LARGE: Record<Mark, readonly string[]> = {
  X: ['#...#', '.#.#.', '..#..', '.#.#.', '#...#'],
  O: ['.###.', '#...#', '#...#', '#...#', '.###.'],
}
const SMALL: Record<Mark, readonly string[]> = {
  X: ['#.#', '.#.', '#.#'],
  O: ['###', '#.#', '###'],
}
// Largest first: a cell shows its mark in the largest pattern it has room for.
const PATTERNS = [LARGE, SMALL] as const

const draw = (pattern: readonly string[]): string[] =>
  pattern.map(row => row.split('').map(dot => (dot === '#' ? '██' : '  ')).join(''))

/** The mark drawn in the largest pattern that fits the cell; null when none does and a letter is drawn. */
export function markArt(mark: Mark, cell: Size): readonly string[] | null {
  for (const patterns of PATTERNS) {
    const pattern = patterns[mark]
    const columns = (pattern[0]?.length ?? 0) * 2
    if (pattern.length <= cell.height && columns + MARGIN <= cell.width) return draw(pattern)
  }
  return null
}

export type Look = { bg: string; fg: string; bold: boolean; text: string }

function background(game: TicTacToe, index: number): string {
  if (game.line.includes(index)) return LINE_BG
  return index === game.cursor ? CURSOR_BG : CELL_BG
}

/** Colors, weight and letter of one cell; the single source for how a cell is drawn. */
export function cellLook(game: TicTacToe, index: number): Look {
  const mark = game.cells[index] ?? ''
  const bg = background(game, index)
  if (mark === '') return { bg, fg: X_COLOR, bold: false, text: ' ' }
  return { bg, fg: mark === 'X' ? X_COLOR : O_COLOR, bold: true, text: mark }
}
