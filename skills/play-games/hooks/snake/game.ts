import type { Direction, Snake } from '../../types'
import type { Random } from '../shared/random'

export const COLUMNS = 20
export const ROWS = 16
export const SIZE = COLUMNS * ROWS

const OPPOSITE: Record<Direction, Direction> = {
  up: 'down', down: 'up', left: 'right', right: 'left',
}

/** Pick a free cell by rank: bounded work even when only one cell is empty. */
export function placeFood(body: readonly number[], random: Random): number | null {
  if (body.length === SIZE) return null
  const occupied = new Uint8Array(SIZE)
  for (const cell of body) occupied[cell] = 1
  let rank = Math.floor(random() * (SIZE - body.length))
  for (let cell = 0; cell < SIZE; cell += 1) {
    if (occupied[cell] === 0 && rank-- === 0) return cell
  }
  return null
}

export function newSnake(best: number, random: Random): Snake {
  const head = Math.floor(ROWS / 2) * COLUMNS + Math.floor(COLUMNS / 2)
  const body = [head, head - 1, head - 2]
  return {
    body, direction: 'right', turns: [], food: placeFood(body, random),
    score: 0, best, isOver: false, hasWon: false, isPaused: false,
  }
}

/** Buffer two corners without allowing a reversal between movement steps. */
export function steer(game: Snake, direction: Direction): Snake {
  if (game.isOver || game.isPaused || game.turns.length >= 2) return game
  const previous = game.turns[game.turns.length - 1] ?? game.direction
  if (direction === previous || direction === OPPOSITE[previous]) return game
  return { ...game, turns: [...game.turns, direction] }
}

export function tick(game: Snake, random: Random): Snake {
  if (game.isOver || game.isPaused || game.body.length === 0) return game
  const direction = game.turns[0] ?? game.direction
  const head = game.body[0]!
  const row = Math.floor(head / COLUMNS) + (direction === 'up' ? -1 : direction === 'down' ? 1 : 0)
  const col = head % COLUMNS + (direction === 'left' ? -1 : direction === 'right' ? 1 : 0)
  const next = row * COLUMNS + col
  const grows = next === game.food
  // The departing tail is safe to enter unless this step grows the snake.
  const collision = game.body.indexOf(next)
  if (row < 0 || row >= ROWS || col < 0 || col >= COLUMNS ||
      (collision >= 0 && (grows || collision < game.body.length - 1))) {
    return { ...game, isOver: true, turns: [] }
  }
  const body = [next, ...game.body.slice(0, grows ? game.body.length : -1)]
  const score = game.score + (grows ? 10 : 0)
  const food = grows ? placeFood(body, random) : game.food
  return {
    ...game, body, direction, turns: game.turns.slice(1), food, score,
    best: Math.max(game.best, score), hasWon: food === null, isOver: food === null,
  }
}

export const togglePause = (game: Snake): Snake =>
  game.isOver ? game : { ...game, isPaused: !game.isPaused }

export const stepMs = (score: number): number => Math.max(90, 240 - Math.floor(score / 50) * 15)

export const cellScale = (columns: number, rows: number): number =>
  Math.max(1, Math.min(Math.floor(columns / (2 * COLUMNS)), Math.floor((rows - 9) / ROWS)))

export const COLORS = ['#202b26', '#66c58c', '#b5f5c9', '#fa9b65'] as const

/** Merge adjacent cells into color runs instead of rendering 320 cell widgets. */
export function boardRuns(game: Snake): { color: string; length: number }[][] {
  const cells = new Uint8Array(SIZE)
  for (const cell of game.body) cells[cell] = 1
  if (game.body[0] !== undefined) cells[game.body[0]] = 2
  if (game.food !== null) cells[game.food] = 3
  return Array.from({ length: ROWS }, (_, row) => {
    const runs: { color: string; length: number }[] = []
    for (let col = 0; col < COLUMNS; col += 1) {
      const color = COLORS[cells[row * COLUMNS + col]!]!
      const last = runs[runs.length - 1]
      if (last?.color === color) last.length += 1
      else runs.push({ color, length: 1 })
    }
    return runs
  })
}
