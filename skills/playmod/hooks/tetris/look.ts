import type { Kind, Tetris } from '../../types'
import { COLUMNS, KINDS, kindIndex, pieceCells, previewOffsets, ghostRow } from './game'

export const BOARD_COLOR = '#1b1b1b'
export const EMPTY_COLOR = '#2a2a2a'
export const GHOST_COLOR = '#4a4a4a'

const KIND_COLORS: Record<Kind, string> = {
  I: '#00f0f0',
  O: '#f0f000',
  T: '#a000f0',
  S: '#00f000',
  Z: '#f00000',
  J: '#0000f0',
  L: '#f0a000',
}

/** The side panel's preview grid: 4 columns by 2 rows. */
export const PREVIEW_COLUMNS = 4
export const PREVIEW_ROWS = 2

const colorOfIndex = (index: number): string =>
  index === 0 ? EMPTY_COLOR : KIND_COLORS[KINDS[index - 1] ?? 'I']

/** The color of each of the 200 board cells: locked cells, then the ghost, then the piece. */
export function boardColors(game: Tetris): string[] {
  const colors = game.cells.map(colorOfIndex)
  const piece = game.piece
  if (piece === null) {
    return colors
  }
  for (const [r, c] of pieceCells({ ...piece, row: ghostRow(game) })) {
    colors[r * COLUMNS + c] = GHOST_COLOR
  }
  for (const [r, c] of pieceCells(piece)) {
    colors[r * COLUMNS + c] = colorOfIndex(kindIndex(piece.kind))
  }
  return colors
}

/** The color of each of the 8 preview cells for the next kind. */
export function previewColors(kind: Kind): string[] {
  const colors = Array<string>(PREVIEW_COLUMNS * PREVIEW_ROWS).fill(EMPTY_COLOR)
  for (const [r, c] of previewOffsets(kind)) {
    colors[r * PREVIEW_COLUMNS + c] = KIND_COLORS[kind]
  }
  return colors
}
