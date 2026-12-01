export type Direction = 'up' | 'down' | 'left' | 'right'

/** Board cells in row-major order; 0 is an empty cell. */
export type Cells = readonly number[]

export type Game = {
  cells: Cells
  score: number
  best: number
  /** True once a 2048 tile has been made; play continues after it. */
  hasWon: boolean
  isOver: boolean
}

export type Hint =
  | { status: 'idle' }
  | { status: 'thinking'; forCells: string }
  | {
      status: 'ready'
      forCells: string
      move: Direction
      reason: string
      source: 'claude' | 'local'
    }
  | { status: 'error'; forCells: string; message: string }

export type Kind = 'I' | 'O' | 'T' | 'S' | 'Z' | 'J' | 'L'

/** A falling piece: its rotation state and the top-left corner of its matrix on the board. */
export type Piece = { kind: Kind; rotation: number; row: number; col: number }

export type Tetris = {
  /** 10 columns by 20 rows, row by row from the top; 0 is empty, 1 to 7 a locked kind. */
  cells: Cells
  piece: Piece | null
  next: Kind
  /** The kinds still to be dealt from the current 7-bag. */
  bag: readonly Kind[]
  score: number
  lines: number
  level: number
  best: number
  isOver: boolean
  isPaused: boolean
}

export type Snake = {
  /** Head first, each position a row-major board index. */
  body: readonly number[]
  direction: Direction
  turns: readonly Direction[]
  food: number | null
  score: number
  best: number
  isOver: boolean
  hasWon: boolean
  isPaused: boolean
}

export type Bounce = {
  /** 5 rows by 12 bricks, row by row from the top; true while the brick stands. */
  bricks: readonly boolean[]
  /** Column of the paddle's left cell. */
  paddle: number
  ball: { x: number; y: number; dx: number; dy: number }
  /** True while the ball rides on the paddle until it is launched. */
  isServing: boolean
  score: number
  best: number
  lives: number
  level: number
  isOver: boolean
  isPaused: boolean
}

export type Sudoku = {
  givens: Cells
  cells: Cells
  solution: Cells
  /** Each cell's pencil marks as a nine-bit mask. */
  notes: readonly number[]
  selected: number
  noteMode: boolean
  hints: number
  isComplete: boolean
}

declare module 'claude-code' {
  interface PluginState {
    play: {
      game2048: Shaped<Game>
      hint2048: Shaped<Hint>
      tetris: Shaped<Tetris>
      snake: Shaped<Snake>
      bounce: Shaped<Bounce>
      sudoku: Shaped<Sudoku>
    }
  }
}
