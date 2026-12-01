import { expect, test } from 'claude-code/testing'
import type { Snake } from '../types'
import { boardRuns, cellScale, COLORS, COLUMNS, newSnake, placeFood, ROWS, SIZE, steer, stepMs, tick, togglePause } from '../hooks/snake/game'

const zero = () => 0
const base = (): Snake => newSnake(0, zero)

test('Snake starts with three cells and food outside its body', () => {
  const game = newSnake(100, zero)
  expect(game.body).toHaveLength(3)
  expect(game.best).toBe(100)
  expect(game.body.includes(game.food!)).toBe(false)
  const after = tick(game, zero)
  expect(after.body[0]).toBe(game.body[0]! + 1)
  expect(after.body).toHaveLength(3)
  expect(game.body[0]).toBe(170)
})

test('food grows the snake, raises its score and keeps the best', () => {
  const game = { ...base(), food: 171 }
  const after = tick(game, zero)
  expect(after.body).toHaveLength(4)
  expect(after.score).toBe(10)
  expect(after.best).toBe(10)
  expect(after.body.includes(after.food!)).toBe(false)
})

test('turns buffer two corners without reversing or accepting repeat keys', () => {
  const game = base()
  expect(steer(game, 'left')).toBe(game)
  expect(steer(game, 'right')).toBe(game)
  const queued = steer(steer(game, 'up'), 'left')
  expect(queued.turns).toEqual(['up', 'left'])
  expect(steer(queued, 'down')).toBe(queued)
  const first = tick(queued, zero)
  expect(first.body[0]).toBe(150)
  expect(first.direction).toBe('up')
  expect(tick(first, zero).body[0]).toBe(149)
  expect(steer(steer(game, 'up'), 'down').turns).toEqual(['up'])
})

test('each wall ends the game without wrapping', () => {
  for (const [head, direction] of [[19, 'right'], [20, 'left'], [0, 'up'], [SIZE - 1, 'down']] as const) {
    const game = { ...base(), body: [head], direction }
    const after = tick(game, zero)
    expect(after.isOver).toBe(true)
    expect(after.body).toEqual([head])
    expect(tick(after, zero)).toBe(after)
    expect(steer(after, 'up')).toBe(after)
  }
})

test('hitting the body ends the game, but the departing tail is safe', () => {
  const game: Snake = { ...base(), body: [21, 22, 42, 41, 40, 20], direction: 'up', turns: ['right'] }
  expect(tick(game, zero).isOver).toBe(true)
  const tail = tick({ ...game, turns: ['left'] }, zero)
  expect(tail.isOver).toBe(false)
  expect(tail.body[0]).toBe(20)
  expect(tail.body).toHaveLength(game.body.length)
})

test('food placement terminates on nearly full and full boards; filling the board wins', () => {
  const body = Array.from({ length: SIZE - 1 }, (_, i) => i)
  expect(placeFood(body, () => 0.999999)).toBe(SIZE - 1)
  expect(placeFood([...body, SIZE - 1], zero)).toBeNull()
  // A continuous serpentine path, with its head beside the final free cell.
  const path = Array.from({ length: ROWS }, (_, row) =>
    Array.from({ length: COLUMNS }, (_, col) => row * COLUMNS + (row % 2 ? COLUMNS - 1 - col : col)),
  ).flat().reverse()
  const game: Snake = { ...base(), body: path.slice(1), direction: 'left', food: path[0]! }
  const won = tick(game, zero)
  expect(won.body).toHaveLength(SIZE)
  expect(won.hasWon).toBe(true)
  expect(won.isOver).toBe(true)
  expect(won.food).toBeNull()
})

test('pause freezes movement and steering; speed and board scale stay bounded', () => {
  const paused = togglePause(base())
  expect(tick(paused, zero)).toBe(paused)
  expect(steer(paused, 'up')).toBe(paused)
  expect(togglePause(paused).isPaused).toBe(false)
  expect(stepMs(0)).toBe(240)
  expect(stepMs(50)).toBe(225)
  expect(stepMs(10000)).toBe(90)
  expect(cellScale(40, 25)).toBe(1)
  expect(cellScale(80, 41)).toBe(2)
})

test('compact rendering preserves every board cell with fewer widgets', () => {
  const game = base()
  const runs = boardRuns(game)
  expect(runs).toHaveLength(ROWS)
  expect(runs.every(row => row.reduce((sum, run) => sum + run.length, 0) === COLUMNS)).toBe(true)
  expect(runs.flat().length).toBeLessThan(30)
  const colors = runs.flatMap(row => row.flatMap(run => Array<string>(run.length).fill(run.color)))
  expect(colors[game.body[0]!]).toBe(COLORS[2])
  expect(colors[game.food!]).toBe(COLORS[3])
  expect(colors.filter(color => color === COLORS[1])).toHaveLength(2)
})
