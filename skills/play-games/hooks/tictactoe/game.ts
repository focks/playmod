import type { Mark, TicTacToe } from '../../types'
import type { Random } from '../shared/random'

type Cells = TicTacToe['cells']
type Tally = TicTacToe['tally']
type Level = TicTacToe['level']

const SIDE = 3
const LINES: readonly (readonly number[])[] = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
]
/** Equal moves are broken in this order: center, corners, then edges. */
const PREFERENCE = [4, 0, 2, 6, 8, 1, 3, 5, 7] as const
/** Chance that the easy computer plays a random cell instead of its best. */
const EASY_BLUNDER = 0.6

const other = (mark: Mark): Mark => (mark === 'X' ? 'O' : 'X')
const clamp = (value: number): number => Math.min(SIDE - 1, Math.max(0, value))
const emptyCells = (cells: Cells): number[] =>
  PREFERENCE.filter(i => cells[i] === '')
const withMark = (cells: Cells, cell: number, mark: Mark): Cells =>
  cells.map((value, i) => (i === cell ? mark : value))

/** The winner of a board, its three cells, `draw` on a full board, or null while play goes on. */
export function winnerOf(cells: Cells): { winner: Mark | 'draw' | null; line: readonly number[] } {
  for (const line of LINES) {
    const [a, b, c] = line as [number, number, number]
    const mark = cells[a]
    if (mark && mark === cells[b] && mark === cells[c]) return { winner: mark, line }
  }
  return { winner: cells.every(cell => cell !== '') ? 'draw' : null, line: [] }
}

export function newTicTacToe(tally: Tally, level: Level, player: Mark): TicTacToe {
  return {
    cells: Array.from({ length: SIDE * SIDE }, () => '' as const),
    cursor: 4, turn: 'X', player, level, winner: null, line: [], tally,
  }
}

/** Moves the cursor by a row and column step, staying on the board. */
export function moveCursor(game: TicTacToe, row: number, col: number): TicTacToe {
  const r = clamp(Math.floor(game.cursor / SIDE) + row)
  const c = clamp((game.cursor % SIDE) + col)
  return r * SIDE + c === game.cursor ? game : { ...game, cursor: r * SIDE + c }
}

function tallied(tally: Tally, game: TicTacToe, winner: Mark | 'draw'): Tally {
  if (winner === 'draw') return { ...tally, draws: tally.draws + 1 }
  return winner === game.player
    ? { ...tally, wins: tally.wins + 1 }
    : { ...tally, losses: tally.losses + 1 }
}

/** Puts `mark` on `cell`, then settles the result and the tally. */
function mark(game: TicTacToe, cell: number, who: Mark): TicTacToe {
  const cells = withMark(game.cells, cell, who)
  const { winner, line } = winnerOf(cells)
  return {
    ...game,
    cells,
    turn: other(who),
    winner,
    line,
    tally: winner === null ? game.tally : tallied(game.tally, game, winner),
  }
}

/** The person's move: only on an empty cell, on their turn, while the game is on. Otherwise the same game. */
export function place(game: TicTacToe, cell: number): TicTacToe {
  const open = Number.isInteger(cell) && cell >= 0 && cell < SIDE * SIDE && game.cells[cell] === ''
  if (!open || game.winner !== null || game.turn !== game.player) return game
  return mark(game, cell, game.player)
}

/** Value of the board for `me`: a quicker win, and a slower loss, score higher. */
// Scores already searched, by board, side to move, computer side and depth. The
// game has a few thousand reachable boards, so the cache stays small, and it
// turns a full search from about half a million positions into a few thousand.
const scored = new Map<string, number>()

function minimax(cells: Cells, toMove: Mark, me: Mark, depth: number): number {
  const key = `${cells.join(',')}|${toMove}|${me}|${depth}`
  const known = scored.get(key)
  if (known !== undefined) return known
  const { winner } = winnerOf(cells)
  const score =
    winner === me ? 10 - depth
    : winner === 'draw' ? 0
    : winner !== null ? depth - 10
    : (() => {
        const scores = emptyCells(cells).map(cell =>
          minimax(withMark(cells, cell, toMove), other(toMove), me, depth + 1))
        return toMove === me ? Math.max(...scores) : Math.min(...scores)
      })()
  scored.set(key, score)
  return score
}

function winningCell(cells: Cells, who: Mark): number | undefined {
  return emptyCells(cells).find(cell => winnerOf(withMark(cells, cell, who)).winner === who)
}

/** Perfect play: a win if there is one, then a block, then the best minimax score. */
function bestCell(cells: Cells, me: Mark): number {
  const immediate = winningCell(cells, me) ?? winningCell(cells, other(me))
  if (immediate !== undefined) return immediate
  let best = -Infinity
  let choice = -1
  for (const cell of emptyCells(cells)) {
    const score = minimax(withMark(cells, cell, me), other(me), me, 1)
    if (score > best) {
      best = score
      choice = cell
    }
  }
  return choice
}

/** The computer's move; the same game when it is not its turn or the game is over. */
export function computerMove(game: TicTacToe, random: Random): TicTacToe {
  if (game.winner !== null || game.turn === game.player) return game
  const open = game.cells.flatMap((value, i) => (value === '' ? [i] : []))
  if (open.length === 0) return game
  const careless = game.level === 'easy' && random() < EASY_BLUNDER
  const cell = careless
    ? open[Math.min(open.length - 1, Math.floor(random() * open.length))]!
    : bestCell(game.cells, game.turn)
  return mark(game, cell, game.turn)
}

export const toggleLevel = (game: TicTacToe): TicTacToe =>
  ({ ...game, level: game.level === 'easy' ? 'hard' : 'easy' })

/** A fresh board; the computer opens when the person plays O. */
export const newRound = (tally: Tally, level: Level, player: Mark, random: Random): TicTacToe =>
  computerMove(newTicTacToe(tally, level, player), random)

/** A fresh board with the person playing the other mark. */
export const swapSides = (game: TicTacToe, random: Random): TicTacToe =>
  newRound(game.tally, game.level, other(game.player), random)
