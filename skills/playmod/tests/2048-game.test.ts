import { expect, test } from 'claude-code/testing'

import { addTile, legalMoves, newGame, play, searchBestMove, slide } from '../hooks/g2048/game'
import { parseHint } from '../hooks/g2048/hint'
import { BOARD_COLOR, numberArt, tileColor, tileSize } from '../hooks/g2048/tile'

// Fixed numbers: 0 picks the first empty cell and a 2 tile.
const first = () => 0

const board = (rows: number[][]) => rows.flat()

test('slides and merges each pair once, toward the move', async () => {
  const cells = board([
    [2, 2, 2, 2],
    [4, 0, 4, 8],
    [2, 2, 4, 4],
    [0, 0, 0, 2],
  ])
  const left = slide(cells, 'left')
  expect(left.cells).toEqual(
    board([
      [4, 4, 0, 0],
      [8, 8, 0, 0],
      [4, 8, 0, 0],
      [2, 0, 0, 0],
    ]),
  )
  expect(left.gained).toBe(4 + 4 + 8 + 4 + 8)
  expect(left.isMoved).toBe(true)

  const right = slide(cells, 'right')
  expect(right.cells.slice(0, 4)).toEqual([0, 0, 4, 4])
  expect(right.cells.slice(4, 8)).toEqual([0, 0, 8, 8])
})

test('slides columns up and down', async () => {
  const cells = board([
    [2, 0, 0, 0],
    [2, 0, 0, 0],
    [4, 0, 0, 0],
    [4, 0, 0, 2],
  ])
  expect(slide(cells, 'up').cells.filter((_, i) => i % 4 === 0)).toEqual([4, 8, 0, 0])
  expect(slide(cells, 'down').cells.filter((_, i) => i % 4 === 0)).toEqual([0, 0, 4, 8])
  expect(slide(cells, 'up').cells[3]).toBe(2)
})

test('a move that shifts nothing is not a move', async () => {
  const cells = board([
    [2, 4, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ])
  expect(slide(cells, 'left').isMoved).toBe(false)
  expect(slide(cells, 'up').isMoved).toBe(false)
  expect(legalMoves(cells)).toEqual(['down', 'right'])
  const game = { cells, score: 0, best: 0, hasWon: false, isOver: false }
  expect(play(game, 'left', first)).toBe(game)
})

test('a new game holds two tiles, and a move adds one', async () => {
  const game = newGame(10, first)
  expect(game.cells.filter(v => v !== 0)).toEqual([2, 2])
  expect(game.best).toBe(10)
  const after = play(game, 'right', first)
  expect(after.score).toBe(4)
  expect(after.cells.filter(v => v !== 0).length).toBe(2)
})

test('a full board with no merge is over, and 2048 is a win', async () => {
  const stuck = board([
    [2, 4, 2, 4],
    [4, 2, 4, 2],
    [2, 4, 2, 4],
    [4, 2, 4, 0],
  ])
  const last = play({ cells: stuck, score: 0, best: 0, hasWon: false, isOver: false }, 'right', first)
  expect(last.cells).toEqual(
    board([
      [2, 4, 2, 4],
      [4, 2, 4, 2],
      [2, 4, 2, 4],
      [2, 4, 2, 4],
    ]),
  )
  expect(last.isOver).toBe(false)
  expect(legalMoves(last.cells)).toEqual(['up', 'down'])

  const full = addTile(stuck, first)
  expect(full[15]).toBe(2)
  expect(legalMoves(full)).toEqual([])
  expect(searchBestMove(full)).toBe(null)

  const almost = board([
    [1024, 1024, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ])
  const won = play({ cells: almost, score: 0, best: 0, hasWon: false, isOver: false }, 'left', first)
  expect(won.hasWon).toBe(true)
  expect(won.score).toBe(2048)
  expect(won.best).toBe(2048)
})

test('local search keeps the big tile in its corner', async () => {
  const cells = board([
    [512, 256, 128, 64],
    [0, 0, 0, 2],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ])
  const move = searchBestMove(cells)
  expect(move === 'left' || move === 'up').toBe(true)
})

test('a hint must name a legal move', async () => {
  expect(parseHint('{"move":"left","reason":"keeps the corner"}', ['left', 'up'])).toEqual({
    move: 'left',
    reason: 'keeps the corner',
  })
  expect(parseHint('Sure: {"move":"up","reason":"x"} done', ['left', 'up'])?.move).toBe('up')
  expect(parseHint('{"move":"down","reason":"x"}', ['left', 'up'])).toBe(null)
  expect(parseHint('no json here', ['left'])).toBe(null)
})

test('tiles are square and fit the pane, and numbers take the largest font that fits', async () => {
  // Twice as many columns as rows looks square in a terminal cell; the board's
  // frame and gaps (5 rows, 10 columns) come out of the pane first.
  expect(tileSize(120, 60)).toEqual({ width: 22, height: 11 })
  expect(tileSize(200, 70)).toEqual({ width: 26, height: 13 })
  // A narrow pane limits the tile as much as a short one does.
  expect(tileSize(40, 70)).toEqual({ width: 6, height: 3 })
  // Never smaller than three rows.
  expect(tileSize(10, 5)).toEqual({ width: 6, height: 3 })

  // Five-row digits once the tile is five rows tall.
  expect(numberArt(2, { width: 10, height: 5 })).toHaveLength(5)
  expect(numberArt(2, { width: 10, height: 5 })?.[0]).toBe('██████')
  // Three-row digits when only three rows fit, or the large ones are too wide.
  expect(numberArt(2, { width: 6, height: 3 })).toEqual(['╺━┓', '┏━┛', '┗━╸'])
  expect(numberArt(2048, { width: 14, height: 7 })?.[0]).toBe('╺━┓┏━┓╻ ╻┏━┓')
  expect(numberArt(2048, { width: 30, height: 15 })?.[0]).toBe('██████ ██████ ██  ██ ██████')
  // Plain text when no font fits.
  expect(numberArt(2048, { width: 10, height: 5 })).toBe(null)
  expect(numberArt(16, { width: 6, height: 3 })).toBe(null)
})

test('tiles use the colors of the original game', async () => {
  expect(tileColor(0).bg).toBe('#cdc1b4')
  expect(tileColor(2)).toEqual({ bg: '#eee4da', fg: '#776e65' })
  expect(tileColor(2048)).toEqual({ bg: '#edc22e', fg: '#f9f6f2' })
  expect(tileColor(4096)).toEqual({ bg: '#3c3a32', fg: '#f9f6f2' })
  expect(BOARD_COLOR).toBe('#bbada0')
})
