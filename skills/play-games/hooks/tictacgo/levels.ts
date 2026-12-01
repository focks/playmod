import type { TtgCell } from '../../types'

/** `rows` use `#` wall, `.` empty, `X` and `O` tiles and `@` the player. */
export type Level = { name: string; rows: readonly string[]; par: number }

export type Parsed = { width: number; height: number; cells: readonly TtgCell[]; player: number }

// The minimum move count of every level is checked against the solver in the tests.
export const LEVELS: readonly Level[] = [
  { name: 'First Step', rows: ['....', '@.OO', '....'], par: 1 },
  { name: 'Column Call', rows: ['.O.', '.O.', '...', '@..'], par: 2 },
  { name: 'Push It', rows: ['..O.', '....', '@O..', '..O.'], par: 3 },
  { name: 'Decoy Row', rows: ['.....', 'XX.X@', '..O..', '.O.O.'], par: 3 },
  { name: 'Middle Seat', rows: ['O.O..', '.....', '.....', '....@'], par: 5 },
  { name: 'Corner Trap', rows: ['XX...', '..X..', '.....', 'O.@.O', '..O..'], par: 6 },
  { name: 'Walled Lane', rows: ['#####.', '@..O..', '#.#.#.', '..O...', '.O....'], par: 7 },
  { name: 'Wrong Way', rows: ['.O...', 'XX.X@', '..O..', '.....'], par: 8 },
  { name: 'Tight Squeeze', rows: ['.@#.O', '.#X..', '.X..O', '.OXX.', '.X...'], par: 11 },
  { name: 'Walled Garden', rows: ['..X..OX', '.O#....', '......O', '..#.###', '.X@..O#'], par: 14 },
  { name: 'Crossroads', rows: ['....OO#', '..XX...', '.OX...@', '.#.#...', '#X.....'], par: 17 },
  { name: 'Long Haul', rows: ['....XO', '...OX.', 'O.#@..', '..#..#', '.X.#.X', '.....#'], par: 26 },
]

export const sizeOf = (level: Level): { width: number; height: number } =>
  ({ width: level.rows[0]?.length ?? 0, height: level.rows.length })

const TILE: Record<string, TtgCell> = { '#': 'W', '.': '', X: 'X', O: 'O', '@': '' }

/** Reads a level's map into the tile layer and the player's index. */
export function parseLevel(level: Level): Parsed {
  const { width, height } = sizeOf(level)
  const text = level.rows.join('')
  if (level.rows.some(row => row.length !== width) || [...text].some(c => !(c in TILE))) {
    throw new Error(`Level "${level.name}" is not a rectangle of # . X O @`)
  }
  if (text.split('@').length !== 2) throw new Error(`Level "${level.name}" needs exactly one @`)
  return { width, height, cells: [...text].map(c => TILE[c]!), player: text.indexOf('@') }
}
