import { expect, test } from 'claude-code/testing'
import type { Sudoku } from '../types'
import { candidates, conflicts, countSolutions, enterDigit, moveSelection, newSudoku, noteDigits, PEERS, revealHint, selectCell, toggleNotes } from '../hooks/sudoku/game'

const solution = Array.from({ length: 81 }, (_, cell) =>
  (Math.floor(cell / 9) * 3 + Math.floor(cell / 27) + cell % 9) % 9 + 1)
const fixture = (): Sudoku => {
  const givens = solution.map((digit, i) => i < 9 ? 0 : digit)
  return { givens, cells: [...givens], solution, notes: Array<number>(81).fill(0),
    selected: 0, noteMode: false, hints: 0, isComplete: false }
}
const seeded = (seed: number) => () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
  return seed / 2 ** 32
}

test('generated Sudoku puzzles have one solution and at least 36 clues across seeds', () => {
  for (const seed of [1, 2, 7, 42, 2026, 123456]) {
    const game = newSudoku(seeded(seed))
    expect(game.cells).toHaveLength(81)
    expect(game.givens.filter(digit => digit !== 0).length).toBeGreaterThanOrEqual(36)
    expect(game.givens.filter(digit => digit === 0).length).toBeGreaterThan(0)
    expect(countSolutions(game.givens)).toBe(1)
    expect(conflicts(game.solution).size).toBe(0)
    expect(game.solution.every(digit => digit >= 1 && digit <= 9)).toBe(true)
    expect(game.givens.every((digit, i) => digit === 0 || digit === game.solution[i])).toBe(true)
    expect(game.givens[game.selected]).toBe(0)
    expect(game.isComplete).toBe(false)
  }
  expect(newSudoku(seeded(1)).givens).not.toEqual(newSudoku(seeded(2)).givens)
})

test('solution counter rejects malformed and conflicting puzzles and stops at two', () => {
  expect(countSolutions([])).toBe(0)
  expect(countSolutions([10, ...solution.slice(1)])).toBe(0)
  expect(countSolutions([2, ...solution.slice(1)])).toBe(0)
  expect(countSolutions(solution)).toBe(1)
  expect(countSolutions(Array<number>(81).fill(0))).toBe(2)
  expect(countSolutions(fixture().givens, 0)).toBe(2)
  const impossible = [...solution]
  impossible[0] = 2; impossible[1] = 0; impossible[9] = 0
  expect(countSolutions(impossible)).toBe(0)
})

test('selection stays on the board and never wraps between rows', () => {
  const game = fixture()
  expect(moveSelection(game, -1, 0)).toBe(game)
  expect(moveSelection(game, 0, -1)).toBe(game)
  expect(moveSelection(game, 1, 0).selected).toBe(9)
  expect(moveSelection(selectCell(game, 8), 0, 1).selected).toBe(8)
  expect(selectCell(game, 81)).toBe(game)
  expect(selectCell(game, -1)).toBe(game)
})

test('entries and erase preserve givens and do not mutate the old state', () => {
  const game = fixture()
  const filled = enterDigit(game, 1)
  expect(filled.cells[0]).toBe(1)
  expect(game.cells[0]).toBe(0)
  expect(enterDigit(filled, 0).cells[0]).toBe(0)
  const given = selectCell(game, 9)
  expect(enterDigit(given, 1)).toBe(given)
  expect(enterDigit(game, 10)).toBe(game)
  expect(enterDigit(game, -1)).toBe(game)
})

test('pencil marks toggle, clear on erase, and disappear from peers on number entry', () => {
  const notes = enterDigit(enterDigit(toggleNotes(fixture()), 1), 2)
  expect(notes.cells[0]).toBe(0)
  expect(noteDigits(notes.notes[0]!)).toBe('1 2')
  expect(noteDigits(enterDigit(notes, 1).notes[0]!)).toBe('2')
  expect(enterDigit(notes, 0).notes[0]).toBe(0)
  const entered = enterDigit(selectCell(toggleNotes(notes), 1), 1)
  expect(noteDigits(entered.notes[0]!)).toBe('2')
  expect(entered.cells[1]).toBe(1)
  const filled = toggleNotes(enterDigit(fixture(), 1))
  expect(enterDigit(filled, 2)).toBe(filled)
})

test('conflicts mark both cells in a row, column or box; candidates use all peers', () => {
  for (const peer of [1, 9, 10]) {
    const cells = Array<number>(81).fill(0)
    cells[0] = 5; cells[peer] = 5
    expect([...conflicts(cells)].sort((a, b) => a - b)).toEqual([0, peer])
  }
  expect(PEERS.every(peers => peers.length === 20 && new Set(peers).size === 20)).toBe(true)
  expect(candidates(fixture().cells, 0)).toBe(1)
})

test('hints work locally, correct a wrong entry, preserve notes mode, and count uses', () => {
  const game = enterDigit(fixture(), 2)
  const hint = revealHint(toggleNotes(game))
  expect(hint.cells[0]).toBe(1)
  expect(hint.noteMode).toBe(true)
  expect(hint.hints).toBe(1)
  expect(revealHint(hint).selected).toBe(1)
})

test('only a correct full board completes the puzzle and completed puzzles cannot change', () => {
  let game = fixture()
  for (let cell = 0; cell < 9; cell += 1) game = enterDigit(selectCell(game, cell), solution[cell]!)
  expect(game.isComplete).toBe(true)
  expect(enterDigit(game, 0)).toBe(game)
  expect(revealHint(game)).toBe(game)
  expect(toggleNotes(game)).toBe(game)
  const wrong = { ...fixture(), cells: solution.map(() => 1) }
  expect(enterDigit(wrong, 1).isComplete).toBe(false)
})
