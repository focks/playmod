import { expect, test } from 'claude-code/testing'
import type { Bounce } from '../types'
import {
  boardRuns, BRICK_COLS, BRICK_ROWS, brickColor, cellScale, COLUMNS, launch, movePaddle, newBounce,
  PADDLE_ROW, PADDLE_WIDTH, ROWS, stepMs, tick, togglePause,
} from '../hooks/bounce/game'

const base = (): Bounce => newBounce(0)
const playing = (ball: Bounce['ball'], extra: Partial<Bounce> = {}): Bounce => ({
  ...base(), isServing: false, ball, ...extra,
})
const noBricks = Array<boolean>(BRICK_ROWS * BRICK_COLS).fill(false)
const only = (...cells: [number, number][]): boolean[] => {
  const bricks = [...noBricks]
  for (const [row, col] of cells) bricks[row * BRICK_COLS + col] = true
  return bricks
}

test('a new game serves the ball from the paddle center with full bricks', () => {
  const game = newBounce(70)
  expect(game.best).toBe(70)
  expect(game.lives).toBe(3)
  expect(game.level).toBe(1)
  expect(game.isServing).toBe(true)
  expect(game.bricks).toHaveLength(60)
  expect(game.bricks.every(Boolean)).toBe(true)
  expect(game.paddle).toBe(Math.floor((COLUMNS - PADDLE_WIDTH) / 2))
  expect(game.ball.x).toBe(game.paddle + 2)
  expect(game.ball.y).toBe(PADDLE_ROW - 1)
  expect(tick(game)).toBe(game)
})

test('launch sends the ball up and right, once', () => {
  const game = base()
  const live = launch(game)
  expect(live.isServing).toBe(false)
  expect(live.ball).toEqual({ ...game.ball, dx: 1, dy: -1 })
  expect(launch(live)).toBe(live)
})

test('a serving ball follows the paddle; movePaddle clamps to the field', () => {
  const game = base()
  const right = movePaddle(game, 2)
  expect(right.paddle).toBe(game.paddle + 2)
  expect(right.ball.x).toBe(right.paddle + 2)
  expect(movePaddle(game, -100).paddle).toBe(0)
  expect(movePaddle(movePaddle(game, -100), -2)).toEqual(movePaddle(game, -100))
  expect(movePaddle(game, 100).paddle).toBe(COLUMNS - PADDLE_WIDTH)
  const live = playing({ x: 5, y: 10, dx: 1, dy: -1 })
  expect(movePaddle(live, 2).ball).toEqual(live.ball)
})

test('walls reflect the ball', () => {
  const bricks = noBricks
  expect(tick(playing({ x: 23, y: 10, dx: 1, dy: -1 }, { bricks })).ball).toEqual({ x: 22, y: 9, dx: -1, dy: -1 })
  expect(tick(playing({ x: 0, y: 10, dx: -1, dy: 1 }, { bricks })).ball).toEqual({ x: 1, y: 11, dx: 1, dy: 1 })
  expect(tick(playing({ x: 10, y: 0, dx: 1, dy: -1 }, { bricks })).ball).toEqual({ x: 11, y: 1, dx: 1, dy: 1 })
})

test('a brick is removed, scored by its row, and the ball turns back', () => {
  // Row 0 brick 3 covers columns 6 and 7 at board row 2.
  const game = playing({ x: 6, y: 3, dx: 1, dy: -1 }, { bricks: only([0, 3], [4, 0]), best: 20 })
  const after = tick(game)
  expect(after.bricks[3]).toBe(false)
  expect(after.bricks[4 * BRICK_COLS]).toBe(true)
  expect(after.score).toBe(50)
  expect(after.best).toBe(50)
  expect(after.ball.dy).toBe(1)
  expect(game.bricks[3]).toBe(true)
  const low = tick(playing({ x: 0, y: 7, dx: 1, dy: -1 }, { bricks: only([4, 0], [0, 5]) }))
  expect(low.score).toBe(10)
  expect(low.ball.dy).toBe(1)
})

test('brick rows start at board row 2 and each brick is two cells wide', () => {
  expect(brickColor(0)).toBe('#e74c3c')
  expect(brickColor(4)).toBe('#3498db')
  // Every other brick is a darker shade, so neighbours read as separate bricks.
  expect(brickColor(0, 1)).toBe('#a93226')
  expect(brickColor(0, 2)).toBe('#e74c3c')
  const top = boardRuns(newBounce(0))[2] ?? []
  expect(top.length).toBe(12)
  expect(top.every(run => run.length === 2)).toBe(true)
  const runs = boardRuns(base())
  expect(runs[1]).toEqual([{ color: '#14181f', length: COLUMNS }])
  expect(runs[2]?.[0]).toEqual({ color: '#e74c3c', length: 2 })
  expect(runs[2]?.[1]).toEqual({ color: '#a93226', length: 2 })
  expect(runs[6]?.[0]).toEqual({ color: '#3498db', length: 2 })
  expect(runs[6]?.reduce((sum, run) => sum + run.length, 0)).toBe(COLUMNS)
  expect(runs[7]).toEqual([{ color: '#14181f', length: COLUMNS }])
})

test('the paddle zones set the ball direction', () => {
  const paddle = 8
  const hit = (x: number, dx: number) =>
    tick(playing({ x, y: PADDLE_ROW - 1, dx, dy: 1 }, { paddle, bricks: noBricks }))
  // Target columns 8..12 are the five paddle cells; the ball moves one column first.
  expect(hit(7, 1).ball).toEqual({ x: 8, y: 16, dx: -1, dy: -1 })
  expect(hit(8, 1).ball).toEqual({ x: 9, y: 16, dx: -1, dy: -1 })
  expect(hit(9, 1).ball).toEqual({ x: 10, y: 16, dx: 1, dy: -1 })
  expect(hit(10, -1).ball).toEqual({ x: 9, y: 16, dx: -1, dy: -1 })
  expect(hit(10, 1).ball).toEqual({ x: 11, y: 16, dx: 1, dy: -1 })
  expect(hit(11, 1).ball).toEqual({ x: 12, y: 16, dx: 1, dy: -1 })
  expect(hit(12, -1).ball).toEqual({ x: 11, y: 16, dx: 1, dy: -1 })
})

test('the center zone keeps the ball direction', () => {
  const paddle = 8
  const centerLeft = tick(playing({ x: 10, y: 16, dx: -1, dy: 1 }, { paddle, bricks: noBricks }))
  expect(centerLeft.ball.dx).toBe(-1)
  expect(centerLeft.ball.x).toBe(9)
  const center = tick(playing({ x: 9, y: 16, dx: 1, dy: 1 }, { paddle, bricks: noBricks }))
  expect(center.ball).toEqual({ x: 10, y: 16, dx: 1, dy: -1 })
})

test('a miss loses a life and serves again', () => {
  const game = playing({ x: 2, y: 16, dx: 1, dy: 1 }, { paddle: 15, bricks: noBricks, score: 30 })
  const low = tick(game)
  expect(low.ball.y).toBe(17)
  expect(low.lives).toBe(3)
  const missed = tick(low)
  expect(missed.lives).toBe(2)
  expect(missed.isServing).toBe(true)
  expect(missed.isOver).toBe(false)
  expect(missed.ball.x).toBe(missed.paddle + 2)
  expect(missed.ball.y).toBe(16)
  expect(missed.score).toBe(30)
})

test('the last miss ends the game and everything then returns the same object', () => {
  const low = playing({ x: 2, y: 17, dx: 1, dy: 1 }, { paddle: 15, bricks: noBricks, lives: 1 })
  const over = tick(low)
  expect(over.isOver).toBe(true)
  expect(over.lives).toBe(0)
  expect(tick(over)).toBe(over)
  expect(movePaddle(over, 2)).toBe(over)
  expect(launch(over)).toBe(over)
  expect(togglePause(over)).toBe(over)
})

test('clearing the last brick starts the next level, serving, with full bricks', () => {
  const game = playing({ x: 6, y: 3, dx: 1, dy: -1 }, { bricks: only([0, 3]), score: 100 })
  const next = tick(game)
  expect(next.level).toBe(2)
  expect(next.score).toBe(150)
  expect(next.bricks).toHaveLength(60)
  expect(next.bricks.every(Boolean)).toBe(true)
  expect(next.isServing).toBe(true)
  expect(next.ball.x).toBe(next.paddle + 2)
  expect(next.lives).toBe(3)
})

test('pause stops the ball and the paddle; resume restores them', () => {
  const live = playing({ x: 5, y: 10, dx: 1, dy: -1 })
  const paused = togglePause(live)
  expect(paused.isPaused).toBe(true)
  expect(tick(paused)).toBe(paused)
  expect(movePaddle(paused, 2)).toBe(paused)
  expect(togglePause(paused).isPaused).toBe(false)
  expect(tick(live).ball.y).toBe(9)
})

test('speed and board scale', () => {
  expect(stepMs(1)).toBe(110)
  expect(stepMs(3)).toBe(90)
  expect(stepMs(7)).toBe(50)
  expect(stepMs(100)).toBe(45)
  expect(cellScale(60, 30)).toBe(1)
  expect(cellScale(120, 60)).toBe(2)
  expect(cellScale(10, 5)).toBe(1)
})

test('boardRuns covers every cell and draws the paddle and ball', () => {
  const game = movePaddle(base(), 0)
  const runs = boardRuns(game)
  expect(runs).toHaveLength(ROWS)
  expect(runs.every(row => row.reduce((sum, run) => sum + run.length, 0) === COLUMNS)).toBe(true)
  const paddleRow = runs[PADDLE_ROW]!.flatMap(run => Array<string>(run.length).fill(run.color))
  expect(paddleRow.filter(color => color === '#ecf0f1')).toHaveLength(PADDLE_WIDTH)
  const ballRow = runs[PADDLE_ROW - 1]!.flatMap(run => Array<string>(run.length).fill(run.color))
  expect(ballRow[game.ball.x]).toBe('#ffffff')
})
