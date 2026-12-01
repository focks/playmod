import type { Direction, TicTacGo, TtgCell } from '../../types'
import { LEVELS, parseLevel, sizeOf } from './levels'
import type { Level } from './levels'

type Cells = readonly TtgCell[]

const DELTAS: Record<Direction, readonly [number, number]> = {
  up: [-1, 0], down: [1, 0], left: [0, -1], right: [0, 1],
}
/** The shortest run of equal tiles that counts as a line. */
const LINE_LENGTH = 3

/** The longest horizontal or vertical run of at least three cells that satisfy `has`, else null. */
function longestRun(width: number, height: number, has: (index: number) => boolean): number[] | null {
  let best: number[] = []
  const scan = (start: number, stride: number, length: number): void => {
    let run: number[] = []
    for (let n = 0; n < length; n += 1) {
      const index = start + n * stride
      run = has(index) ? [...run, index] : []
      if (run.length > best.length) best = run
    }
  }
  for (let row = 0; row < height; row += 1) scan(row * width, 1, width)
  for (let col = 0; col < width; col += 1) scan(col, width, height)
  return best.length >= LINE_LENGTH ? best : null
}

/** The O line (the player counts as an O) and the X line on a board, each the longest run found or null. */
export function lines(
  cells: Cells, width: number, height: number, player: number,
): { oLine: number[] | null; xLine: number[] | null } {
  return {
    oLine: longestRun(width, height, i => cells[i] === 'O' || i === player),
    xLine: longestRun(width, height, i => cells[i] === 'X'),
  }
}

/**
 * The tile layer and player after one step, or null when the step does
 * nothing: into a wall or the edge, or a push with no empty cell behind the
 * tile. A tile is pushed one cell; nothing is pulled or chained.
 */
export function applyMove(
  cells: Cells, width: number, height: number, player: number, dir: Direction,
): { cells: Cells; player: number } | null {
  const [dr, dc] = DELTAS[dir]
  const row = Math.floor(player / width) + dr
  const col = (player % width) + dc
  if (row < 0 || col < 0 || row >= height || col >= width) return null
  const target = row * width + col
  const tile = cells[target]
  if (tile === 'W') return null
  if (tile === '' || tile === undefined) return { cells, player: target }
  const rowBehind = row + dr
  const colBehind = col + dc
  if (rowBehind < 0 || colBehind < 0 || rowBehind >= height || colBehind >= width) return null
  const behind = rowBehind * width + colBehind
  if (cells[behind] !== '') return null
  return {
    cells: cells.map((value, i) => (i === target ? '' : i === behind ? tile : value)),
    player: target,
  }
}

/** A game before any level is loaded: `levelCount` levels, none solved. */
export const newTicTacGo = (levelCount: number = LEVELS.length): TicTacGo => ({
  level: 0,
  cells: [],
  player: 0,
  history: [],
  moves: 0,
  status: 'playing',
  solved: Array.from({ length: levelCount }, () => false),
  best: Array.from({ length: levelCount }, () => null),
})

/** Starts a level (clamped to the available ones) from its map, keeping progress. */
export function loadLevel(game: TicTacGo, index: number, levels: readonly Level[] = LEVELS): TicTacGo {
  const level = Math.min(levels.length - 1, Math.max(0, Math.floor(index)))
  const { cells, player } = parseLevel(levels[level]!)
  return { ...game, level, cells, player, history: [], moves: 0, status: 'playing' }
}

export const reset = (game: TicTacGo, levels: readonly Level[] = LEVELS): TicTacGo =>
  loadLevel(game, game.level, levels)

export const nextLevel = (game: TicTacGo, levels: readonly Level[] = LEVELS): TicTacGo =>
  game.level >= levels.length - 1 ? game : loadLevel(game, game.level + 1, levels)

export const previousLevel = (game: TicTacGo, levels: readonly Level[] = LEVELS): TicTacGo =>
  game.level <= 0 ? game : loadLevel(game, game.level - 1, levels)

const withValue = <T>(values: readonly T[], index: number, value: T): T[] =>
  values.map((old, i) => (i === index ? value : old))

/**
 * One move. Frozen once the level is won or lost, and a step that does
 * nothing returns the same game. A line of Xs loses even when the same move
 * also makes a line of Os. A win records the level as solved and keeps the
 * fewest moves.
 */
export function step(game: TicTacGo, dir: Direction, levels: readonly Level[] = LEVELS): TicTacGo {
  if (game.status !== 'playing') return game
  const level = levels[game.level]
  if (level === undefined) return game
  const { width, height } = sizeOf(level)
  const moved = applyMove(game.cells, width, height, game.player, dir)
  if (moved === null) return game
  const moves = game.moves + 1
  const { oLine, xLine } = lines(moved.cells, width, height, moved.player)
  const history = [...game.history, { cells: game.cells, player: game.player }]
  if (xLine !== null) return { ...game, ...moved, history, moves, status: 'lost' }
  if (oLine === null) return { ...game, ...moved, history, moves, status: 'playing' }
  const old = game.best[game.level] ?? null
  return {
    ...game,
    ...moved,
    history,
    moves,
    status: 'won',
    solved: withValue(game.solved, game.level, true),
    best: withValue(game.best, game.level, old === null ? moves : Math.min(old, moves)),
  }
}

/** Reverts the last move, a winning or losing one included; the same game when there is none. */
export function undo(game: TicTacGo): TicTacGo {
  const previous = game.history[game.history.length - 1]
  if (previous === undefined) return game
  return {
    ...game,
    cells: previous.cells,
    player: previous.player,
    history: game.history.slice(0, -1),
    moves: game.moves - 1,
    status: 'playing',
  }
}
