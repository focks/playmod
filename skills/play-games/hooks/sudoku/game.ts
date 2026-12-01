import type { Sudoku } from '../../types'
import type { Random } from '../shared/random'

const ALL = 0x1ff
const SIDE = 9
const rowOf = (cell: number): number => Math.floor(cell / SIDE)
const colOf = (cell: number): number => cell % SIDE
const boxOf = (cell: number): number => Math.floor(rowOf(cell) / 3) * 3 + Math.floor(colOf(cell) / 3)
const bitOf = (digit: number): number => 1 << (digit - 1)

/** Shared peer lists keep note cleanup and conflict detection off the hot path. */
export const PEERS: readonly (readonly number[])[] = Array.from({ length: 81 }, (_, cell) =>
  Array.from({ length: 81 }, (_, peer) => peer).filter(peer => peer !== cell &&
    (rowOf(peer) === rowOf(cell) || colOf(peer) === colOf(cell) || boxOf(peer) === boxOf(cell))),
)

function shuffled(values: readonly number[], random: Random): number[] {
  const result = [...values]
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1))
    ;[result[i], result[j]] = [result[j]!, result[i]!]
  }
  return result
}

export function candidates(cells: readonly number[], cell: number): number {
  if (cells[cell] !== 0) return 0
  let used = 0
  for (const peer of PEERS[cell] ?? []) {
    if (cells[peer] !== 0) used |= bitOf(cells[peer]!)
  }
  return ALL & ~used
}

/** Bit-mask search, most constrained cell first; stop at two solutions.
 * A budget exhausted search returns two, so generation never mistakes it for uniqueness.
 */
export function countSolutions(input: readonly number[], budget = 20_000): number {
  if (input.length !== 81) return 0
  const cells = [...input]
  const rows = new Uint16Array(9)
  const cols = new Uint16Array(9)
  const boxes = new Uint16Array(9)
  for (let cell = 0; cell < 81; cell += 1) {
    const digit = cells[cell]!
    if (!Number.isInteger(digit) || digit < 0 || digit > 9) return 0
    if (digit === 0) continue
    const bit = bitOf(digit), r = rowOf(cell), c = colOf(cell), b = boxOf(cell)
    if (((rows[r]! | cols[c]! | boxes[b]!) & bit) !== 0) return 0
    rows[r] = rows[r]! | bit; cols[c] = cols[c]! | bit; boxes[b] = boxes[b]! | bit
  }
  let remaining = budget
  function search(): number {
    if (--remaining < 0) return 2
    let chosen = -1, mask = 0, fewest = 10
    for (let cell = 0; cell < 81; cell += 1) {
      if (cells[cell] !== 0) continue
      const available = ALL & ~(rows[rowOf(cell)]! | cols[colOf(cell)]! | boxes[boxOf(cell)]!)
      if (available === 0) return 0
      let count = 0
      for (let bits = available; bits !== 0; bits &= bits - 1) count += 1
      if (count < fewest) { chosen = cell; mask = available; fewest = count }
      if (count === 1) break
    }
    if (chosen < 0) return 1
    const r = rowOf(chosen), c = colOf(chosen), b = boxOf(chosen)
    let total = 0
    while (mask !== 0 && total < 2) {
      const bit = mask & -mask
      mask &= mask - 1
      cells[chosen] = 32 - Math.clz32(bit)
      rows[r] = rows[r]! | bit; cols[c] = cols[c]! | bit; boxes[b] = boxes[b]! | bit
      total += search()
      rows[r] = rows[r]! ^ bit; cols[c] = cols[c]! ^ bit; boxes[b] = boxes[b]! ^ bit
    }
    cells[chosen] = 0
    return Math.min(2, total)
  }
  return search()
}

/** Randomized valid grid, then at most 81 bounded uniqueness checks; created only on demand. */
export function newSudoku(random: Random): Sudoku {
  const groups = [0, 1, 2]
  const rows = shuffled(groups, random).flatMap(band => shuffled(groups, random).map(row => band * 3 + row))
  const cols = shuffled(groups, random).flatMap(stack => shuffled(groups, random).map(col => stack * 3 + col))
  const digits = shuffled([1, 2, 3, 4, 5, 6, 7, 8, 9], random)
  const solution = rows.flatMap(row => cols.map(col => digits[(row * 3 + Math.floor(row / 3) + col) % 9]!))
  const givens = [...solution]
  let clues = 81
  for (const cell of shuffled(Array.from({ length: 81 }, (_, i) => i), random)) {
    const digit = givens[cell]!
    givens[cell] = 0
    if (countSolutions(givens) !== 1) givens[cell] = digit
    else clues -= 1
    if (clues === 36) break
  }
  return {
    givens, cells: [...givens], solution, notes: Array<number>(81).fill(0),
    selected: givens.indexOf(0), noteMode: false, hints: 0, isComplete: false,
  }
}

export const selectCell = (game: Sudoku, cell: number): Sudoku =>
  Number.isInteger(cell) && cell >= 0 && cell < 81 && cell !== game.selected
    ? { ...game, selected: cell } : game

export function moveSelection(game: Sudoku, row: number, col: number): Sudoku {
  const r = Math.max(0, Math.min(8, rowOf(game.selected) + row))
  const c = Math.max(0, Math.min(8, colOf(game.selected) + col))
  return selectCell(game, r * 9 + c)
}

export function enterDigit(game: Sudoku, digit: number): Sudoku {
  if (game.isComplete || game.givens[game.selected] !== 0 ||
      !Number.isInteger(digit) || digit < 0 || digit > 9) return game
  const cell = game.selected
  if (game.noteMode && digit !== 0) {
    if (game.cells[cell] !== 0) return game
    const notes = [...game.notes]
    notes[cell] = notes[cell]! ^ bitOf(digit)
    return { ...game, notes }
  }
  if (game.cells[cell] === digit && game.notes[cell] === 0) return game
  const cells = [...game.cells], notes = [...game.notes]
  cells[cell] = digit
  notes[cell] = 0
  if (digit !== 0) for (const peer of PEERS[cell]!) notes[peer] = notes[peer]! & ~bitOf(digit)
  return { ...game, cells, notes, isComplete: cells.every((value, i) => value === game.solution[i]) }
}

export const toggleNotes = (game: Sudoku): Sudoku =>
  game.isComplete ? game : { ...game, noteMode: !game.noteMode }

/** Local hint: reveal the selected cell, or the first remaining incorrect/empty cell. */
export function revealHint(game: Sudoku): Sudoku {
  if (game.isComplete) return game
  const selected = game.cells[game.selected] !== game.solution[game.selected]
    ? game.selected : game.cells.findIndex((value, i) => value !== game.solution[i])
  if (selected < 0) return game
  const next = enterDigit({ ...game, selected, noteMode: false }, game.solution[selected]!)
  return { ...next, noteMode: game.noteMode, hints: game.hints + 1 }
}

export function conflicts(cells: readonly number[]): ReadonlySet<number> {
  const result = new Set<number>()
  for (let cell = 0; cell < 81; cell += 1) {
    if (cells[cell] !== 0 && PEERS[cell]!.some(peer => cells[peer] === cells[cell])) result.add(cell)
  }
  return result
}

export const noteDigits = (mask: number): string =>
  Array.from({ length: 9 }, (_, i) => i + 1).filter(digit => (mask & bitOf(digit)) !== 0).join(' ')
