import type { Kind, Piece, Tetris } from '../../types'

export const COLUMNS = 10
export const ROWS = 20
export const KINDS: readonly Kind[] = ['I', 'O', 'T', 'S', 'Z', 'J', 'L']

/** A source of numbers in [0, 1); injected so tests can fix the pieces. */
export type Random = () => number

export const cryptoRandom: Random = () => {
  const word = crypto.getRandomValues(new Uint32Array(1))[0] ?? 0
  return word / 2 ** 32
}

const LINE_SCORES = [0, 100, 300, 500, 800] as const
const KICKS = [0, -1, 1, -2, 2] as const

const MATRICES: Record<Kind, readonly string[]> = {
  I: ['....', '####', '....', '....'],
  O: ['##', '##'],
  T: ['.#.', '###', '...'],
  S: ['.##', '##.', '...'],
  Z: ['##.', '.##', '...'],
  J: ['#..', '###', '...'],
  L: ['..#', '###', '...'],
}

type Offset = readonly [row: number, col: number]

const offsetsOf = (matrix: readonly string[]): Offset[] =>
  matrix.flatMap((line, r) =>
    [...line].flatMap((ch, c): Offset[] => (ch === '#' ? [[r, c]] : [])),
  )

// Clockwise turn of a square matrix: new[r][c] = old[n - 1 - c][r].
const turn = (matrix: readonly string[]): string[] =>
  matrix.map((_, r) => matrix.map((__, c) => matrix[matrix.length - 1 - c]?.[r] ?? '.').join(''))

const rotationsOf = (kind: Kind): readonly (readonly Offset[])[] => {
  const states: string[][] = [[...MATRICES[kind]]]
  for (let i = 1; i < 4; i += 1) {
    states.push(turn(states[i - 1] ?? []))
  }
  return states.map(offsetsOf)
}

const SHAPES: Record<Kind, readonly (readonly Offset[])[]> = {
  I: rotationsOf('I'),
  O: rotationsOf('O'),
  T: rotationsOf('T'),
  S: rotationsOf('S'),
  Z: rotationsOf('Z'),
  J: rotationsOf('J'),
  L: rotationsOf('L'),
}

/** Index 1 to 7 a kind is stored under in `cells`. */
export const kindIndex = (kind: Kind): number => KINDS.indexOf(kind) + 1

/** Board [row, col] of each of a piece's four squares. */
export const pieceCells = (piece: Piece): Offset[] =>
  (SHAPES[piece.kind][piece.rotation % 4] ?? []).map(([r, c]) => [piece.row + r, piece.col + c])

/** The piece's squares in its first rotation, moved to the matrix's top-left corner. */
export const previewOffsets = (kind: Kind): Offset[] => {
  const shape = SHAPES[kind][0] ?? []
  const top = Math.min(...shape.map(([r]) => r))
  const left = Math.min(...shape.map(([, c]) => c))
  return shape.map(([r, c]) => [r - top, c - left])
}

const fits = (cells: readonly number[], piece: Piece): boolean =>
  pieceCells(piece).every(
    ([r, c]) =>
      r >= 0 && r < ROWS && c >= 0 && c < COLUMNS && cells[r * COLUMNS + c] === 0,
  )

const spawnAt = (kind: Kind): Piece => ({
  kind,
  rotation: 0,
  row: 0,
  col: Math.floor((COLUMNS - (MATRICES[kind][0]?.length ?? 0)) / 2),
})

/** Deals one kind from the bag, refilling it with a shuffled set of all seven when empty. */
export function drawKind(
  bag: readonly Kind[],
  random: Random,
): { kind: Kind; bag: readonly Kind[] } {
  const pool = bag.length > 0 ? [...bag] : [...KINDS]
  if (bag.length === 0) {
    for (let i = pool.length - 1; i > 0; i -= 1) {
      const j = Math.floor(random() * (i + 1))
      const held = pool[i] as Kind
      pool[i] = pool[j] as Kind
      pool[j] = held
    }
  }
  const [kind, ...rest] = pool
  return { kind: kind as Kind, bag: rest }
}

export function newTetris(best: number, random: Random): Tetris {
  const first = drawKind([], random)
  const second = drawKind(first.bag, random)
  return {
    cells: Array<number>(COLUMNS * ROWS).fill(0),
    piece: spawnAt(first.kind),
    next: second.kind,
    bag: second.bag,
    score: 0,
    lines: 0,
    level: 1,
    best,
    isOver: false,
    isPaused: false,
  }
}

const isIdle = (game: Tetris): boolean => game.isOver || game.isPaused || game.piece === null

const shifted = (game: Tetris, dCol: number): Tetris => {
  if (isIdle(game) || game.piece === null) {
    return game
  }
  const piece = { ...game.piece, col: game.piece.col + dCol }
  return fits(game.cells, piece) ? { ...game, piece } : game
}

export const moveLeft = (game: Tetris): Tetris => shifted(game, -1)
export const moveRight = (game: Tetris): Tetris => shifted(game, 1)

/** Turns the piece clockwise, trying sideways kicks in turn; unchanged when none fit. */
export function rotate(game: Tetris): Tetris {
  if (isIdle(game) || game.piece === null) {
    return game
  }
  const turned = { ...game.piece, rotation: (game.piece.rotation + 1) % 4 }
  for (const kick of KICKS) {
    const piece = { ...turned, col: turned.col + kick }
    if (fits(game.cells, piece)) {
      return { ...game, piece }
    }
  }
  return game
}

/** The row the piece's matrix would sit at after falling straight down; -1 without a piece. */
export function ghostRow(game: Tetris): number {
  if (game.piece === null) {
    return -1
  }
  let row = game.piece.row
  while (fits(game.cells, { ...game.piece, row: row + 1 })) {
    row += 1
  }
  return row
}

/** Writes the piece into the board, clears full rows, scores, and deals the next piece. */
function lock(game: Tetris, piece: Piece, random: Random): Tetris {
  const written = [...game.cells]
  for (const [r, c] of pieceCells(piece)) {
    written[r * COLUMNS + c] = kindIndex(piece.kind)
  }
  const rows = Array.from({ length: ROWS }, (_, r) => written.slice(r * COLUMNS, (r + 1) * COLUMNS))
  const kept = rows.filter(row => row.some(v => v === 0))
  const cleared = ROWS - kept.length
  const cells = [
    ...Array<number>(cleared * COLUMNS).fill(0),
    ...kept.flat(),
  ]
  const lines = game.lines + cleared
  const score = game.score + (LINE_SCORES[cleared] ?? 0) * game.level
  const dealt = drawKind(game.bag, random)
  const spawned = spawnAt(game.next)
  const isOver = !fits(cells, spawned)
  return {
    ...game,
    cells,
    piece: isOver ? null : spawned,
    next: dealt.kind,
    bag: dealt.bag,
    score,
    lines,
    level: Math.floor(lines / 10) + 1,
    best: Math.max(game.best, score),
    isOver,
  }
}

/** One gravity step: the piece falls a row, or locks when it cannot. */
export function tick(game: Tetris, random: Random): Tetris {
  if (isIdle(game) || game.piece === null) {
    return game
  }
  const piece = { ...game.piece, row: game.piece.row + 1 }
  return fits(game.cells, piece) ? { ...game, piece } : lock(game, game.piece, random)
}

/** Moves the piece down a row for a point; locks it like gravity when it cannot move. */
export function softDrop(game: Tetris, random: Random): Tetris {
  if (isIdle(game) || game.piece === null) {
    return game
  }
  const piece = { ...game.piece, row: game.piece.row + 1 }
  if (!fits(game.cells, piece)) {
    return lock(game, game.piece, random)
  }
  const score = game.score + 1
  return { ...game, piece, score, best: Math.max(game.best, score) }
}

/** Drops the piece to its landing row for two points a row, then locks it. */
export function hardDrop(game: Tetris, random: Random): Tetris {
  if (isIdle(game) || game.piece === null) {
    return game
  }
  const row = ghostRow(game)
  const score = game.score + 2 * (row - game.piece.row)
  return lock(
    { ...game, score, best: Math.max(game.best, score) },
    { ...game.piece, row },
    random,
  )
}

export const togglePause = (game: Tetris): Tetris =>
  game.isOver ? game : { ...game, isPaused: !game.isPaused }

/** Milliseconds between gravity steps at a level: 1000 down to 100. */
export const gravityMs = (level: number): number => Math.max(100, 1000 - (level - 1) * 100)

// Rows the pane spends on everything but the board: the status line, the two
// rows of buttons and the gaps between them.
const CHROME_ROWS = 8
// Columns between the board and the side panel.
export const PANEL_GAP = 2
// The side panel's narrowest width: room for "Score 999999".
const PANEL_MIN_WIDTH = 12

/** The side panel's width at cell size k: fixed, so the board never shifts as the score grows. */
export const panelWidth = (k: number): number => Math.max(PANEL_MIN_WIDTH, 4 * 2 * k)

/** Columns the board and side panel take together at cell size k. */
export const rowWidth = (k: number): number => COLUMNS * 2 * k + PANEL_GAP + panelWidth(k)

/**
 * Cell size multiplier: a board cell is `2 * k` columns by `k` rows, the
 * largest k that fits the board (20 rows) and the side panel in the body.
 */
export function cellScale(bodyColumns: number, bodyRows: number): number {
  let k = Math.max(1, Math.floor((bodyRows - CHROME_ROWS) / ROWS))
  while (k > 1 && rowWidth(k) > bodyColumns) {
    k -= 1
  }
  return k
}
