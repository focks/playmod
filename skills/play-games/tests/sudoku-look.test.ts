import { expect, test } from 'claude-code/testing'

import type { Sudoku } from '../types'
import { newSudoku, PEERS } from '../hooks/sudoku/game'
import {
  CELL_BG, CHROME_ROWS, CONFLICT_FG, ENTRY_FG, GIVEN_FG, PEER_BG, SAME_DIGIT_BG, SELECTED_BG,
  boardHeight, boardWidth, cellHeight, cellLook, cellWidth,
} from '../hooks/sudoku/look'

function seeded(): () => number {
  let state = 12345
  return () => {
    state = (state * 1103515245 + 12345) % 2147483648
    return state / 2147483648
  }
}

const base = (): Sudoku => newSudoku(seeded())
const emptyCells = (game: Sudoku): number[] =>
  game.cells.flatMap((value, i) => (value === 0 ? [i] : []))
const withCells = (game: Sudoku, changes: Record<number, number>): Sudoku => {
  const cells = [...game.cells]
  for (const [i, v] of Object.entries(changes)) cells[Number(i)] = v
  return { ...game, cells }
}

test('a cell is 2k+1 columns wide and k rows tall, so a digit centers', () => {
  for (const k of [1, 2, 3, 4]) expect(cellWidth(k) % 2).toBe(1)
  expect(cellWidth(1)).toBe(3)
  expect(cellWidth(3)).toBe(7)
})

test('board size counts nine cells, the lines inside boxes, two box gaps and the frame', () => {
  // Per axis: 2 frame + 2 box gaps + 6 thin lines (two inside each box).
  expect(boardWidth(1)).toBe(9 * 3 + 10)
  expect(boardHeight(1)).toBe(9 + 10)
  expect(boardWidth(2)).toBe(9 * 5 + 10)
  expect(boardHeight(3)).toBe(27 + 10)
})

test('the largest cell height that fits both pane dimensions is chosen', () => {
  expect(cellHeight(60, 30)).toBe(1)
  expect(cellHeight(60, 45)).toBe(2)
  expect(cellHeight(200, 200)).toBe(10)
  expect(cellHeight(400, 200)).toBe(Math.floor((200 - CHROME_ROWS - 10) / 9))
  expect(cellHeight(10, 10)).toBe(1)
  expect(cellHeight(200, 30)).toBe(1)
  expect(cellHeight(60, 200)).toBe(2)
  for (const columns of [31, 40, 49, 66, 67, 88, 89, 120]) {
    for (const rows of [13, 30, 45, 60]) {
      const k = cellHeight(columns, rows)
      expect(k).toBeGreaterThanOrEqual(1)
      if (k > 1) {
        expect(boardWidth(k)).toBeLessThanOrEqual(columns)
        expect(boardHeight(k) + CHROME_ROWS).toBeLessThanOrEqual(rows)
      }
      const bigger = k + 1
      expect(boardWidth(bigger) > columns || boardHeight(bigger) + CHROME_ROWS > rows).toBe(true)
    }
  }
})

test('the selected cell is strong and its row, column and box are tinted', () => {
  const game = { ...base(), selected: emptyCells(base())[0]! }
  expect(cellLook(game, game.selected).bg).toBe(SELECTED_BG)
  const peer = PEERS[game.selected]!.find(i => game.cells[i] === 0)!
  expect(cellLook(game, peer).bg).toBe(PEER_BG)
  const stranger = game.cells.findIndex((_, i) => i !== game.selected && !PEERS[game.selected]!.includes(i))
  expect(cellLook(game, stranger).bg).toBe(CELL_BG)
})

test('cells holding the selected digit are marked, wherever they are', () => {
  const game = base()
  const given = game.cells.findIndex(value => value !== 0)
  const digit = game.cells[given]!
  const selected = { ...game, selected: given }
  const twins = game.cells.flatMap((value, i) => (value === digit && i !== given ? [i] : []))
  expect(twins.length).toBeGreaterThan(0)
  for (const i of twins) expect(cellLook(selected, i).bg).toBe(SAME_DIGIT_BG)
  expect(cellLook(selected, given).bg).toBe(SELECTED_BG)
})

test('an empty selected cell does not mark other empty cells as the same digit', () => {
  const game = base()
  const [first, second] = emptyCells(game)
  const look = cellLook({ ...game, selected: first! }, second!)
  expect(look.bg).not.toBe(SAME_DIGIT_BG)
})

test('givens are bold dark, entries are blue, empty cells are blank', () => {
  const game = base()
  const given = game.cells.findIndex(value => value !== 0)
  expect(cellLook(game, given)).toMatchObject({ fg: GIVEN_FG, bold: true, text: String(game.cells[given]) })
  const [empty] = emptyCells(game)
  expect(cellLook(game, empty!).text).toBe(' ')
  const entered = withCells(game, { [empty!]: game.solution[empty!]! })
  expect(cellLook(entered, empty!)).toMatchObject({ fg: ENTRY_FG, bold: false, text: String(game.solution[empty!]) })
})

test('a conflicting digit is red and a selected conflict keeps the selected background', () => {
  const game = base()
  const given = game.cells.findIndex(value => value !== 0)
  const peer = PEERS[given]!.find(i => game.cells[i] === 0)!
  const clash = withCells(game, { [peer]: game.cells[given]! })
  expect(cellLook(clash, peer).fg).toBe(CONFLICT_FG)
  expect(cellLook(clash, given).fg).toBe(CONFLICT_FG)
  expect(cellLook({ ...clash, selected: peer }, peer)).toMatchObject({ fg: CONFLICT_FG, bg: SELECTED_BG })
})

test('notes show as a mark, or as digits when the cell is wide enough', () => {
  const game = base()
  const [empty] = emptyCells(game)
  const noted = { ...game, notes: game.notes.map((mask, i) => (i === empty ? 0b101 : mask)) }
  expect(cellLook(noted, empty!).text).toBe('·')
  expect(cellLook(noted, empty!, { room: 5 }).text).toBe('1 3')
  expect(cellLook(noted, empty!, { room: 2 }).text).toBe('·')
})
