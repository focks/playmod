import type { Cells, Direction, Game } from '../../types'

export const SIZE = 4
export const DIRECTIONS: readonly Direction[] = ['up', 'left', 'down', 'right']
export const GOAL = 2048

/** A source of numbers in [0, 1); injected so tests can fix the tiles. */
export type Random = () => number

export const cryptoRandom: Random = () => {
  const word = crypto.getRandomValues(new Uint32Array(1))[0] ?? 0
  return word / 2 ** 32
}

/** Cell indices of each line, ordered from the edge the tiles slide toward. */
const linesFor = (dir: Direction): number[][] =>
  Array.from({ length: SIZE }, (_, i) => {
    const line = Array.from({ length: SIZE }, (_, j) =>
      dir === 'left' || dir === 'right' ? i * SIZE + j : j * SIZE + i,
    )
    return dir === 'right' || dir === 'down' ? line.reverse() : line
  })

/** Slides one line toward index 0, merging each pair of equal tiles once. */
const slideLine = (values: number[]): { line: number[]; gained: number } => {
  const tiles = values.filter(v => v !== 0)
  const merged: number[] = []
  let gained = 0
  for (let i = 0; i < tiles.length; i += 1) {
    const here = tiles[i] ?? 0
    if (here === tiles[i + 1]) {
      merged.push(here * 2)
      gained += here * 2
      i += 1
    } else {
      merged.push(here)
    }
  }
  const line = [...merged, ...Array(SIZE - merged.length).fill(0)]
  return { line, gained }
}

export type Slide = { cells: Cells; gained: number; isMoved: boolean }

export const slide = (cells: Cells, dir: Direction): Slide => {
  const next = [...cells]
  let gained = 0
  for (const indices of linesFor(dir)) {
    const result = slideLine(indices.map(i => cells[i] ?? 0))
    gained += result.gained
    indices.forEach((cell, j) => {
      next[cell] = result.line[j] ?? 0
    })
  }
  const isMoved = next.some((v, i) => v !== cells[i])
  return { cells: next, gained, isMoved }
}

export const emptyIndices = (cells: Cells): number[] =>
  cells.flatMap((v, i) => (v === 0 ? [i] : []))

/** Places a 2 (90%) or a 4 (10%) on a random empty cell. */
export const addTile = (cells: Cells, random: Random): Cells => {
  const empty = emptyIndices(cells)
  if (empty.length === 0) {
    return cells
  }
  const at = empty[Math.floor(random() * empty.length)] ?? empty[0]
  const value = random() < 0.9 ? 2 : 4
  return cells.map((v, i) => (i === at ? value : v))
}

export const legalMoves = (cells: Cells): Direction[] =>
  DIRECTIONS.filter(dir => slide(cells, dir).isMoved)

export const newGame = (best: number, random: Random): Game => ({
  cells: addTile(addTile(Array(SIZE * SIZE).fill(0), random), random),
  score: 0,
  best,
  hasWon: false,
  isOver: false,
})

/** Plays one move; answers the same game when the move shifts nothing. */
export const play = (game: Game, dir: Direction, random: Random): Game => {
  if (game.isOver) {
    return game
  }
  const moved = slide(game.cells, dir)
  if (!moved.isMoved) {
    return game
  }
  const cells = addTile(moved.cells, random)
  const score = game.score + moved.gained
  return {
    cells,
    score,
    best: Math.max(game.best, score),
    hasWon: game.hasWon || cells.some(v => v >= GOAL),
    isOver: legalMoves(cells).length === 0,
  }
}

export const cellsKey = (cells: Cells): string => cells.join(',')

/** The board as aligned text rows, `.` for an empty cell. */
export const boardText = (cells: Cells): string =>
  Array.from({ length: SIZE }, (_, r) =>
    cells
      .slice(r * SIZE, r * SIZE + SIZE)
      .map(v => String(v === 0 ? '.' : v).padStart(5))
      .join(''),
  ).join('\n')

// Snake-shaped weights: keeps the largest tile in the top-left corner and
// the rest descending along the rows.
const WEIGHTS = [
  65536, 32768, 16384, 8192, 512, 1024, 2048, 4096, 256, 128, 64, 32, 2, 4, 8,
  16,
]
const EMPTY_BONUS = 4096

const evaluate = (cells: Cells): number =>
  cells.reduce((sum, v, i) => sum + v * (WEIGHTS[i] ?? 0), 0) +
  emptyIndices(cells).length * EMPTY_BONUS

const bestReply = (cells: Cells): number => {
  const replies = DIRECTIONS.map(dir => slide(cells, dir)).filter(s => s.isMoved)
  return replies.length === 0
    ? evaluate(cells) / 2
    : Math.max(...replies.map(s => evaluate(s.cells)))
}

/** Expected value of a slid board over every tile the game could add. */
const expectation = (cells: Cells): number => {
  const empty = emptyIndices(cells)
  if (empty.length === 0) {
    return bestReply(cells)
  }
  const total = empty.reduce((sum, at) => {
    const withTwo = cells.map((v, i) => (i === at ? 2 : v))
    const withFour = cells.map((v, i) => (i === at ? 4 : v))
    return sum + 0.9 * bestReply(withTwo) + 0.1 * bestReply(withFour)
  }, 0)
  return total / empty.length
}

/**
 * A two-ply expectimax search: the move whose expected position after the
 * random tile and the best reply scores highest. Null when no move is left.
 */
export const searchBestMove = (cells: Cells): Direction | null => {
  const scored = legalMoves(cells).map(dir => ({
    dir,
    value: expectation(slide(cells, dir).cells),
  }))
  const best = scored.reduce<{ dir: Direction; value: number } | null>(
    (top, one) => (top === null || one.value > top.value ? one : top),
    null,
  )
  return best?.dir ?? null
}
