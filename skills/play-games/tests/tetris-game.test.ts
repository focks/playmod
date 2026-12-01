import { expect, test } from 'claude-code/testing'

import type { Kind, Tetris } from '../types'
import {
  cellScale,
  COLUMNS,
  drawKind,
  ghostRow,
  gravityMs,
  hardDrop,
  KINDS,
  moveLeft,
  moveRight,
  newTetris,
  pieceCells,
  ROWS,
  rotate,
  softDrop,
  tick,
  togglePause,
} from '../hooks/tetris/game'

// Fixed numbers: 0 always picks the first slot when shuffling.
const zero = () => 0

const base = (): Tetris => newTetris(0, zero)

const filled = (rows: readonly number[], skip: readonly number[] = []): number[] => {
  const cells = Array<number>(COLUMNS * ROWS).fill(0)
  for (const r of rows) {
    for (let c = 0; c < COLUMNS; c += 1) {
      if (!skip.includes(c)) {
        cells[r * COLUMNS + c] = 1
      }
    }
  }
  return cells
}

const placed = (game: Tetris, kind: Kind, rotation: number, row: number, col: number): Tetris => ({
  ...game,
  piece: { kind, rotation, row, col },
})

const columnsOf = (game: Tetris): number[] => pieceCells(game.piece!).map(([, c]) => c)

test('a new game has a piece, a next kind and an empty board', () => {
  const game = base()
  expect(game.cells).toHaveLength(200)
  expect(game.cells.every(v => v === 0)).toBe(true)
  expect(game.piece).not.toBeNull()
  expect(KINDS).toContain(game.next)
  expect(game.score).toBe(0)
  expect(game.level).toBe(1)
  expect(game.isOver).toBe(false)
  expect(newTetris(900, zero).best).toBe(900)
})

test('left and right stop at the walls', () => {
  let game = placed(base(), 'T', 0, 0, 3)
  for (let i = 0; i < 20; i += 1) {
    game = moveLeft(game)
  }
  expect(Math.min(...columnsOf(game))).toBe(0)
  const atWall = moveLeft(game)
  expect(atWall).toBe(game)
  for (let i = 0; i < 20; i += 1) {
    game = moveRight(game)
  }
  expect(Math.max(...columnsOf(game))).toBe(COLUMNS - 1)
  expect(moveRight(game)).toBe(game)
})

test('rotating at a wall kicks the piece sideways', () => {
  const game = placed(base(), 'I', 1, 0, -2)
  expect(columnsOf(game)).toEqual([0, 0, 0, 0])
  const turned = rotate(game)
  expect(turned.piece?.rotation).toBe(2)
  expect(Math.min(...columnsOf(turned))).toBe(0)
})

test('rotating does nothing when no kick fits', () => {
  const game = { ...placed(base(), 'I', 1, 0, 3), cells: filled([2], [5]) }
  expect(rotate(game)).toBe(game)
})

test('a tick moves the piece down, then locks it on the floor and spawns the next', () => {
  const game = base()
  const row = game.piece!.row
  const next = game.next
  const down = tick(game, zero)
  expect(down.piece?.row).toBe(row + 1)

  const low = placed(game, 'O', 0, ROWS - 2, 4)
  const locked = tick(low, zero)
  expect(locked.cells.filter(v => v !== 0)).toHaveLength(4)
  expect(locked.piece?.kind).toBe(next)
  expect(locked.piece?.row).toBe(0)
  expect(locked.cells[(ROWS - 1) * COLUMNS + 4]).not.toBe(0)
})

test('a full row clears for 100 times the level', () => {
  const game = { ...placed(base(), 'I', 0, ROWS - 2, 0), cells: filled([ROWS - 1], [0, 1, 2, 3]) }
  const after = tick(game, zero)
  expect(after.lines).toBe(1)
  expect(after.score).toBe(100)
  expect(after.cells.every(v => v === 0)).toBe(true)
})

test('four rows at once score 800', () => {
  const game = { ...placed(base(), 'I', 1, ROWS - 4, 7), cells: filled([16, 17, 18, 19], [9]) }
  const after = tick(game, zero)
  expect(after.lines).toBe(4)
  expect(after.score).toBe(800)
  expect(after.best).toBe(800)
})

test('the level rises after ten lines', () => {
  const game = {
    ...placed(base(), 'I', 0, ROWS - 2, 0),
    cells: filled([ROWS - 1], [0, 1, 2, 3]),
    lines: 9,
  }
  const after = tick(game, zero)
  expect(after.lines).toBe(10)
  expect(after.level).toBe(2)
  const second = { ...placed(after, 'I', 0, ROWS - 2, 0), cells: filled([ROWS - 1], [0, 1, 2, 3]) }
  expect(tick(second, zero).score).toBe(after.score + 200)
})

test('a hard drop scores 2 per row and locks', () => {
  const game = placed(base(), 'O', 0, 0, 4)
  const dropped = hardDrop(game, zero)
  expect(dropped.score).toBe(2 * (ROWS - 2))
  expect(dropped.cells.filter(v => v !== 0)).toHaveLength(4)
  expect(dropped.cells[(ROWS - 1) * COLUMNS + 4]).not.toBe(0)
})

test('a soft drop scores 1 and locks when the piece cannot move', () => {
  const game = placed(base(), 'O', 0, 5, 4)
  const down = softDrop(game, zero)
  expect(down.piece?.row).toBe(6)
  expect(down.score).toBe(1)
  const low = softDrop(placed(game, 'O', 0, ROWS - 2, 4), zero)
  expect(low.cells.filter(v => v !== 0)).toHaveLength(4)
  expect(low.score).toBe(0)
})

test('the game ends when the next piece cannot spawn, then nothing moves', () => {
  const cells = filled([0], [0, 1, 2, 3, 6, 7, 8, 9])
  const game: Tetris = { ...placed(base(), 'I', 0, ROWS - 2, 0), cells, next: 'O' }
  const over = tick(game, zero)
  expect(over.isOver).toBe(true)
  expect(moveLeft(over)).toBe(over)
  expect(moveRight(over)).toBe(over)
  expect(rotate(over)).toBe(over)
  expect(softDrop(over, zero)).toBe(over)
  expect(hardDrop(over, zero)).toBe(over)
  expect(tick(over, zero)).toBe(over)
})

test('pausing stops ticks and moves, and resuming brings them back', () => {
  const game = base()
  const paused = togglePause(game)
  expect(paused.isPaused).toBe(true)
  expect(tick(paused, zero)).toBe(paused)
  expect(moveLeft(paused)).toBe(paused)
  expect(rotate(paused)).toBe(paused)
  expect(hardDrop(paused, zero)).toBe(paused)
  expect(togglePause(paused).isPaused).toBe(false)
})

test('any seven consecutive draws from a fresh bag are all seven kinds', () => {
  let bag: readonly Kind[] = []
  const seen: Kind[] = []
  for (let i = 0; i < 7; i += 1) {
    const drawn = drawKind(bag, () => 0.37)
    seen.push(drawn.kind)
    bag = drawn.bag
  }
  expect([...seen].sort()).toEqual([...KINDS].sort())
  expect(bag).toHaveLength(0)
})

test('the ghost is the row the piece would land on', () => {
  expect(ghostRow(placed(base(), 'I', 0, 0, 3))).toBe(ROWS - 2)
  expect(ghostRow(placed(base(), 'I', 1, 0, 3))).toBe(ROWS - 4)
  const blocked = { ...placed(base(), 'O', 0, 0, 4), cells: filled([10]) }
  expect(ghostRow(blocked)).toBe(8)
})

test('gravity speeds up with the level and stops at 100 ms', () => {
  expect(gravityMs(1)).toBe(1000)
  expect(gravityMs(2)).toBe(900)
  expect(gravityMs(10)).toBe(100)
  expect(gravityMs(30)).toBe(100)
})

test('cells grow with the pane and never drop below one', () => {
  expect(cellScale(60, 30)).toBe(1)
  expect(cellScale(120, 60)).toBe(2)
  expect(cellScale(10, 10)).toBe(1)
})
