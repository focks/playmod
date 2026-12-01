import type { TicTacGo } from '../../types'
import { markArt } from '../tictactoe/look'
import type { Size } from '../tictactoe/look'
import { LEVELS, sizeOf } from './levels'

export const BOARD_COLOR = '#8d7f71'
export const CELL_BG = '#f5f0e6'
export const WALL_BG = '#636e72'
export const WIN_BG = '#b8e994'
export const LOSE_BG = '#fab1a0'
export const X_COLOR = '#e74c3c'
export const O_COLOR = '#3498db'
// Green on a light green cell, so the player never reads as one of the blue O tiles.
export const PLAYER_COLOR = '#1e8449'
export const PLAYER_BG = '#d5f5e3'
export const EYE_COLOR = '#2d3436'

// Thin line, one column or row, between cells.
export const LINE = 1
// The frame around the board: two columns, one row.
export const FRAME = { columns: 2, rows: 1 } as const
// Rows the pane spends outside the board: the title (which can wrap), the
// status, the two button rows and the gaps between those blocks.
export const CHROME_ROWS = 9
// The largest cell height; boards run up to 7 by 6 cells and a bigger cell
// only floods the pane.
export const MAX_CELL_HEIGHT = 5
// A mark keeps one blank column on each side of its cell.
const MARGIN = 2

export type Kind = 'wall' | 'X' | 'O' | 'player' | 'empty'
export type Segment = { text: string; color: string }
export type ArtRow = readonly Segment[]

/** Cell width for height k: even, with a blank column each side of a mark. */
export const cellWidth = (k: number): number => 2 * k + MARGIN

/** Columns a board of `width` cells takes at cell height k, lines and frame included. */
export const boardWidth = (k: number, width: number): number =>
  width * cellWidth(k) + (width - 1) * LINE + 2 * FRAME.columns

/** Rows a board of `height` cells takes at cell height k, lines and frame included. */
export const boardHeight = (k: number, height: number): number =>
  height * k + (height - 1) * LINE + 2 * FRAME.rows

/** The largest cell height, from 1 up to MAX_CELL_HEIGHT, whose board fits the pane body. */
export function cellHeight(bodyColumns: number, bodyRows: number, width: number, height: number): number {
  const byRows = Math.floor((bodyRows - CHROME_ROWS - boardHeight(0, height)) / height)
  const byColumns = Math.floor((bodyColumns - boardWidth(0, width)) / (width * 2))
  return Math.max(1, Math.min(MAX_CELL_HEIGHT, byRows, byColumns))
}

// The player is an O with two eyes: `#` ring, `e` eye, `.` blank; each dot is two columns.
const PLAYER_LARGE: readonly string[] = ['.###.', '#e.e#', '#...#', '#...#', '.###.']

function playerArt(cell: Size): readonly ArtRow[] | null {
  const columns = (PLAYER_LARGE[0]?.length ?? 0) * 2
  if (PLAYER_LARGE.length > cell.height || columns + MARGIN > cell.width) return null
  return PLAYER_LARGE.map(row => row.split('').reduce<Segment[]>((segments, dot) => {
    const color = dot === 'e' ? EYE_COLOR : PLAYER_COLOR
    const text = dot === '.' ? '  ' : '██'
    const last = segments[segments.length - 1]
    return last?.color === color
      ? [...segments.slice(0, -1), { color, text: last.text + text }]
      : [...segments, { color, text }]
  }, []))
}

/** Block art for a tile or the player in the largest pattern the cell fits; null when a letter is drawn. */
export function cellArt(kind: Kind, cell: Size): readonly ArtRow[] | null {
  if (kind === 'player') return playerArt(cell)
  if (kind !== 'X' && kind !== 'O') return null
  const art = markArt(kind, cell)
  const color = kind === 'X' ? X_COLOR : O_COLOR
  return art === null ? null : art.map(text => [{ text, color }])
}

export type Found = { oLine: readonly number[] | null; xLine: readonly number[] | null }
export type Look = { kind: Kind; bg: string; fg: string; bold: boolean; text: string }

export function kindOf(game: TicTacGo, index: number): Kind {
  if (index === game.player) return 'player'
  const tile = game.cells[index]
  return tile === 'W' ? 'wall' : tile === 'X' || tile === 'O' ? tile : 'empty'
}

/** Colors, weight and letter of one cell; the single source for how a cell is drawn. */
export function cellLook(game: TicTacGo, index: number, found: Found): Look {
  const kind = kindOf(game, index)
  const bg = kind === 'wall' ? WALL_BG
    : found.xLine?.includes(index) ? LOSE_BG
    : found.oLine?.includes(index) ? WIN_BG
    : kind === 'player' ? PLAYER_BG
    : CELL_BG
  const text = kind === 'empty' || kind === 'wall' ? ' ' : kind === 'player' ? '@' : kind
  const fg = kind === 'X' ? X_COLOR : kind === 'O' ? O_COLOR : PLAYER_COLOR
  return { kind, bg, fg, bold: true, text }
}

/** Width and height of the level being played, in cells. */
export const gridOf = (game: TicTacGo): { width: number; height: number } =>
  sizeOf(LEVELS[game.level] ?? LEVELS[0]!)
