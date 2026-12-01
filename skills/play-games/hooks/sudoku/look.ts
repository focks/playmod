import type { Sudoku } from '../../types'
import { conflicts, noteDigits, PEERS } from './game'

export const BOARD_COLOR = '#8d7f71'
export const SELECTED_BG = '#f6d365'
export const PEER_BG = '#e8e1d3'
export const SAME_DIGIT_BG = '#cfe3f5'
export const CELL_BG = '#fbf8f1'
export const GIVEN_FG = '#2d3436'
export const ENTRY_FG = '#0b5ed7'
export const CONFLICT_FG = '#d63031'
export const NOTE_FG = '#6c5f52'
// Thin lines between the cells of a 3x3 box.
export const LINE_COLOR = '#c9bcae'

// Blank frame column or row around the board and between 3x3 boxes.
export const GAP = 1
// Thin line, one cell thick, between the cells inside a box.
export const LINE = 1
const SIDE = 9
// Per axis: a frame on both sides and two gaps between boxes (4 * GAP), and
// two lines inside each of the three boxes (6 * LINE).
const SPARE = 4 * GAP + 6 * LINE
// Rows the pane spends outside the board: title, status, position line, two
// button rows and the three gaps between those blocks.
export const CHROME_ROWS = 8

export type Look = { bg: string; fg: string; bold: boolean; text: string }
export type LookOptions = {
  clashes?: ReadonlySet<number>
  /** Columns available for note digits inside the cell. */
  room?: number
}

/** Cell width for height k: odd, so a single digit sits in the middle column. */
export const cellWidth = (k: number): number => 2 * k + 1

/** Columns the board takes: nine cells, the lines inside boxes, box gaps and frame. */
export const boardWidth = (k: number): number => SIDE * cellWidth(k) + SPARE

/** Rows the board takes: nine cells, the lines inside boxes, box gaps and frame. */
export const boardHeight = (k: number): number => SIDE * k + SPARE

/** The largest cell height, at least 1, whose board fits the pane body. */
export function cellHeight(bodyColumns: number, bodyRows: number): number {
  const byRows = Math.floor((bodyRows - CHROME_ROWS - SPARE) / SIDE)
  const byColumns = Math.floor((bodyColumns - SIDE - SPARE) / (SIDE * 2))
  return Math.max(1, Math.min(byRows, byColumns))
}

function background(game: Sudoku, index: number): string {
  if (index === game.selected) return SELECTED_BG
  const shown = game.cells[game.selected] ?? 0
  if (shown !== 0 && game.cells[index] === shown) return SAME_DIGIT_BG
  return PEERS[game.selected]?.includes(index) ? PEER_BG : CELL_BG
}

function noteText(mask: number, room: number): string {
  const digits = noteDigits(mask)
  return digits.length <= room ? digits : '·'
}

/** Colors, weight and text of one cell; the single source for how a cell is drawn. */
export function cellLook(game: Sudoku, index: number, options: LookOptions = {}): Look {
  const { clashes = conflicts(game.cells), room = 1 } = options
  const value = game.cells[index] ?? 0
  const bg = background(game, index)
  if (value === 0) {
    const mask = game.notes[index] ?? 0
    return { bg, fg: NOTE_FG, bold: false, text: mask === 0 ? ' ' : noteText(mask, room) }
  }
  const isGiven = (game.givens[index] ?? 0) !== 0
  const fg = clashes.has(index) ? CONFLICT_FG : isGiven ? GIVEN_FG : ENTRY_FG
  return { bg, fg, bold: isGiven, text: String(value) }
}
