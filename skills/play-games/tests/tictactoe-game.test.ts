import { expect, test } from 'claude-code/testing'

import type { Mark, TicTacToe } from '../types'
import {
  computerMove, moveCursor, newRound, newTicTacToe, place, swapSides, toggleLevel, winnerOf,
} from '../hooks/tictactoe/game'

const NONE = { wins: 0, losses: 0, draws: 0 }
const never = (): number => {
  throw new Error('random must not be used')
}
const board = (rows: string): TicTacToe['cells'] =>
  rows.replace(/\s/g, '').split('').map(c => (c === '.' ? '' : (c as Mark)))
const withBoard = (rows: string, turn: Mark, player: Mark = 'X', level: 'easy' | 'hard' = 'hard'): TicTacToe => ({
  ...newTicTacToe(NONE, level, player), cells: board(rows), turn,
})

test('winnerOf finds every row, column and diagonal and reports the line', () => {
  const lines = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]]
  for (const mark of ['X', 'O'] as const) {
    for (const line of lines) {
      const cells = Array.from({ length: 9 }, (_, i) => (line.includes(i) ? mark : ''))
      expect(winnerOf(cells)).toEqual({ winner: mark, line })
    }
  }
})

test('winnerOf reports a draw on a full board with no line and null while play goes on', () => {
  expect(winnerOf(board('XOX XOO OXX'))).toEqual({ winner: 'draw', line: [] })
  expect(winnerOf(board('XO. ... ...'))).toEqual({ winner: null, line: [] })
  expect(winnerOf(board('.........'))).toEqual({ winner: null, line: [] })
})

test('a new game is empty, X to move, with the cursor in the middle', () => {
  const tally = { wins: 2, losses: 1, draws: 3 }
  expect(newTicTacToe(tally, 'easy', 'O')).toEqual({
    cells: Array(9).fill(''), cursor: 4, turn: 'X', player: 'O', level: 'easy', winner: null, line: [], tally,
  })
})

test('moveCursor steps by row and column and clamps at the edges', () => {
  const game = { ...newTicTacToe(NONE, 'hard', 'X'), cursor: 0 }
  expect(moveCursor(game, -1, 0).cursor).toBe(0)
  expect(moveCursor(game, 0, -1).cursor).toBe(0)
  expect(moveCursor(game, 1, 0).cursor).toBe(3)
  expect(moveCursor(game, 0, 1).cursor).toBe(1)
  expect(moveCursor({ ...game, cursor: 8 }, 1, 0).cursor).toBe(8)
  expect(moveCursor({ ...game, cursor: 8 }, 0, 1).cursor).toBe(8)
  expect(moveCursor({ ...game, cursor: 4 }, 1, 0).cursor).toBe(7)
  expect(moveCursor({ ...game, cursor: 2 }, 0, 1).cursor).toBe(2)
  expect(moveCursor({ ...game, cursor: 3 }, 0, -1).cursor).toBe(3)
})

test('place puts the mark, passes the turn and leaves the input untouched', () => {
  const game = newTicTacToe(NONE, 'hard', 'X')
  const frozen = Object.freeze({ ...game, cells: Object.freeze([...game.cells]) }) as TicTacToe
  const next = place(frozen, 0)
  expect(next.cells[0]).toBe('X')
  expect(next.turn).toBe('O')
  expect(next.winner).toBeNull()
  expect(frozen.cells[0]).toBe('')
})

test('place refuses an occupied cell, the wrong turn and a finished game, returning the same object', () => {
  const played = place(newTicTacToe(NONE, 'hard', 'X'), 0)
  expect(place(played, 0)).toBe(played)
  expect(place(played, 1)).toBe(played)
  const afterComputer = { ...played, turn: 'X' as const }
  expect(place(afterComputer, 0)).toBe(afterComputer)
  const won = place(withBoard('XX. OO. ...', 'X'), 2)
  expect(won.winner).toBe('X')
  expect(place(won, 8)).toBe(won)
  const game = newTicTacToe(NONE, 'hard', 'X')
  expect(place(game, -1)).toBe(game)
  expect(place(game, 9)).toBe(game)
})

test('a player win records the line and one win', () => {
  const won = place(withBoard('XX. OO. ...', 'X'), 2)
  expect(won).toMatchObject({ winner: 'X', line: [0, 1, 2], tally: { wins: 1, losses: 0, draws: 0 } })
})

test('a computer win records one loss', () => {
  const lost = computerMove(withBoard('XX. OO. X..', 'O'), never)
  expect(lost).toMatchObject({ winner: 'O', line: [3, 4, 5], tally: { wins: 0, losses: 1, draws: 0 } })
})

test('a full board records one draw', () => {
  const drawn = place(withBoard('XOX XOO OX.', 'X'), 8)
  expect(drawn).toMatchObject({ winner: 'draw', line: [], tally: { wins: 0, losses: 0, draws: 1 } })
})

test('hard takes an immediate win and blocks an immediate loss', () => {
  const win = computerMove(withBoard('OXX .O. ...', 'O'), never)
  expect(win.cells[8]).toBe('O')
  expect(win.winner).toBe('O')
  const block = computerMove(withBoard('XX. .O. ...', 'O'), never)
  expect(block.cells[2]).toBe('O')
  const both = computerMove(withBoard('XX. .O. O..', 'O'), never)
  expect(both.winner).toBe('O')
  expect(both.cells[2]).toBe('O')
})

test('hard answers a corner opening in the center and an empty board in the center', () => {
  expect(computerMove(place(newTicTacToe(NONE, 'hard', 'X'), 0), never).cells[4]).toBe('O')
  expect(computerMove(newTicTacToe(NONE, 'hard', 'O'), never).cells[4]).toBe('X')
})

test('computerMove does nothing on the person turn or once the game is over', () => {
  const game = newTicTacToe(NONE, 'hard', 'X')
  expect(computerMove(game, never)).toBe(game)
  const won = place(withBoard('XX. OO. ...', 'X'), 2)
  expect(computerMove(won, never)).toBe(won)
})

// Every sequence of human moves against the hard computer: it must never lose.
function explore(game: TicTacToe, human: Mark): number {
  if (game.winner !== null) {
    expect(game.winner).not.toBe(human)
    return 1
  }
  let leaves = 0
  game.cells.forEach((cell, i) => {
    if (cell !== '') return
    const after = place(game, i)
    leaves += explore(after.winner === null ? computerMove(after, never) : after, human)
  })
  return leaves
}

test('hard never loses to any sequence of human moves, moving second', () => {
  const leaves = explore(newTicTacToe(NONE, 'hard', 'X'), 'X')
  expect(leaves).toBeGreaterThan(100)
})

test('hard never loses to any sequence of human moves, moving first', () => {
  const start = computerMove(newTicTacToe(NONE, 'hard', 'O'), never)
  expect(explore(start, 'O')).toBeGreaterThan(50)
})

test('easy plays a random empty cell below 0.6 and the hard move otherwise', () => {
  const game = place(newTicTacToe(NONE, 'easy', 'X'), 0)
  const calls: number[] = []
  const sequence = (values: number[]) => () => {
    const value = values.shift() ?? 0
    calls.push(value)
    return value
  }
  // 0.0 picks the first empty cell (1); the index draw uses the next value.
  const random = computerMove(game, sequence([0.1, 0.0]))
  expect(random.cells[1]).toBe('O')
  expect(calls.length).toBeGreaterThanOrEqual(2)
  const last = computerMove(game, sequence([0.1, 0.99]))
  expect(last.cells[8]).toBe('O')
  const hard = computerMove(game, sequence([0.9]))
  expect(hard.cells[4]).toBe('O')
})

test('toggleLevel flips between easy and hard and keeps the board', () => {
  const game = place(newTicTacToe(NONE, 'hard', 'X'), 0)
  const easy = toggleLevel(game)
  expect(easy).toEqual({ ...game, level: 'easy' })
  expect(toggleLevel(easy).level).toBe('hard')
})

test('swapSides starts a new game as the other mark and the computer opens as X', () => {
  const tally = { wins: 1, losses: 2, draws: 3 }
  const game = place({ ...newTicTacToe(tally, 'easy', 'X') }, 0)
  const swapped = swapSides(game, () => 0.9)
  expect(swapped.player).toBe('O')
  expect(swapped.level).toBe('easy')
  expect(swapped.tally).toEqual(tally)
  expect(swapped.cells.filter(c => c === 'X')).toHaveLength(1)
  expect(swapped.cells.filter(c => c === 'O')).toHaveLength(0)
  expect(swapped.turn).toBe('O')
  const back = swapSides(swapped, () => 0.9)
  expect(back.player).toBe('X')
  expect(back.cells.every(c => c === '')).toBe(true)
  expect(back.turn).toBe('X')
})

test('newRound keeps the mark and has the computer open when the person plays O', () => {
  const round = newRound(NONE, 'hard', 'O', never)
  expect(round.cells.filter(c => c !== '')).toHaveLength(1)
  expect(round.turn).toBe('O')
  expect(newRound(NONE, 'hard', 'X', never).cells.every(c => c === '')).toBe(true)
})
