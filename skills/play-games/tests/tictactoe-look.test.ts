import { expect, test } from 'claude-code/testing'

import type { Mark, TicTacToe } from '../types'
import { newTicTacToe } from '../hooks/tictactoe/game'
import {
  BOARD_COLOR, CELL_BG, CHROME_ROWS, CURSOR_BG, LINE_BG, O_COLOR, X_COLOR,
  boardHeight, boardWidth, cellHeight, cellLook, cellWidth, markArt, MAX_CELL_HEIGHT,
} from '../hooks/tictactoe/look'

const game = (cells: string, extra: Partial<TicTacToe> = {}): TicTacToe => ({
  ...newTicTacToe({ wins: 0, losses: 0, draws: 0 }, 'hard', 'X'),
  cells: cells.replace(/\s/g, '').split('').map(c => (c === '.' ? '' : (c as Mark))),
  ...extra,
})

test('a cell is 2k+2 columns by k rows, even so a mark centers', () => {
  for (const k of [1, 2, 3, 4, 5, 8]) expect(cellWidth(k) % 2).toBe(0)
  expect(cellWidth(1)).toBe(4)
  expect(cellWidth(3)).toBe(8)
  expect(cellWidth(5)).toBe(12)
})

test('the board is three cells and two thin lines per axis', () => {
  // Three cells, two lines, and a frame of two columns and one row each side.
  expect(boardWidth(3)).toBe(3 * 8 + 2 + 4)
  expect(boardHeight(3)).toBe(3 * 3 + 2 + 2)
  expect(boardWidth(5)).toBe(3 * 12 + 2 + 4)
  expect(boardHeight(1)).toBe(7)
})

test('the largest cell height that fits both pane dimensions is chosen', () => {
  expect(cellHeight(60, 30)).toBe(Math.floor((30 - CHROME_ROWS - 4) / 3))
  expect(cellHeight(10, 10)).toBe(1)
  // Capped, so a huge pane gets 14 by 6 cells rather than a board filling it.
  expect(cellHeight(1000, 1000)).toBe(MAX_CELL_HEIGHT)
  expect(cellHeight(89, 57)).toBe(6)
  for (const columns of [20, 31, 40, 49, 66, 88, 89, 120]) {
    for (const rows of [13, 20, 30, 45, 60]) {
      const k = cellHeight(columns, rows)
      expect(k).toBeGreaterThanOrEqual(1)
      if (k > 1) {
        expect(boardWidth(k)).toBeLessThanOrEqual(columns)
        expect(boardHeight(k) + CHROME_ROWS).toBeLessThanOrEqual(rows)
      }
      // Below the cap, one size up would not fit.
      if (k < MAX_CELL_HEIGHT) {
        const bigger = k + 1
        expect(boardWidth(bigger) > columns || boardHeight(bigger) + CHROME_ROWS > rows).toBe(true)
      }
    }
  }
})

test('marks are large block art in a big cell', () => {
  const x = markArt('X', { width: cellWidth(5), height: 5 })!
  const o = markArt('O', { width: cellWidth(5), height: 5 })!
  expect(x).toHaveLength(5)
  expect(o).toHaveLength(5)
  expect(x.every(row => row.length === 10)).toBe(true)
  expect(x[0]).toBe('██      ██')
  expect(x[2]).toBe('    ██    ')
  expect(o[0]).toBe('  ██████  ')
  expect(o[2]).toBe('██      ██')
})

test('marks shrink to a 3x3 pattern, then to a plain letter', () => {
  const small = markArt('X', { width: cellWidth(3), height: 3 })!
  expect(small).toEqual(['██  ██', '  ██  ', '██  ██'])
  expect(markArt('O', { width: cellWidth(4), height: 4 })).toEqual(['██████', '██  ██', '██████'])
  expect(markArt('X', { width: cellWidth(2), height: 2 })).toBeNull()
  expect(markArt('O', { width: cellWidth(1), height: 1 })).toBeNull()
  // A tall cell that is too narrow cannot take the pattern.
  expect(markArt('X', { width: 6, height: 9 })).toBeNull()
  expect(markArt('X', { width: 40, height: 4 })).toHaveLength(3)
})

test('each larger cell never draws a smaller mark than the one before', () => {
  let rows = 0
  for (let k = 1; k <= 12; k += 1) {
    const art = markArt('X', { width: cellWidth(k), height: k })
    const height = art?.length ?? 0
    expect(height).toBeGreaterThanOrEqual(rows)
    rows = height
  }
  expect(rows).toBe(5)
})

test('the cursor cell is gold, the winning line green, and the rest cream', () => {
  const g = game('X.. .O. ...', { cursor: 4 })
  expect(cellLook(g, 4).bg).toBe(CURSOR_BG)
  expect(cellLook(g, 0).bg).toBe(CELL_BG)
  const won = game('XXX OO. ...', { cursor: 4, winner: 'X', line: [0, 1, 2] })
  expect(cellLook(won, 1).bg).toBe(LINE_BG)
  expect(cellLook(won, 4).bg).toBe(CURSOR_BG)
  expect(cellLook(game('XXX OO. ...', { cursor: 1, winner: 'X', line: [0, 1, 2] }), 1).bg).toBe(LINE_BG)
})

test('X is red, O is blue, both bold, with their letter as text', () => {
  const g = game('XO. ... ...')
  expect(cellLook(g, 0)).toMatchObject({ fg: X_COLOR, bold: true, text: 'X' })
  expect(cellLook(g, 1)).toMatchObject({ fg: O_COLOR, bold: true, text: 'O' })
  expect(cellLook(g, 2).text).toBe(' ')
  expect(X_COLOR).toBe('#e74c3c')
  expect(O_COLOR).toBe('#3498db')
  expect(BOARD_COLOR).toBe('#8d7f71')
})
