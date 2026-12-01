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

export type Pong = {
  /** Row of the top cell of the player's 4-cell paddle, in column 1. */
  player: number
  /** Row of the top cell of the computer's 4-cell paddle, in column 30. */
  computer: number
  /** One cell; dx is -1 or 1, dy is -1, 0 or 1. */
  ball: { x: number; y: number; dx: number; dy: number }
  playerScore: number
  computerScore: number
  /** True while the ball waits beside the server's paddle. */
  isServing: boolean
  server: 'player' | 'computer'
  /** Games the player has won, kept across sessions. */
  wins: number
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

export type Mark = 'X' | 'O'

export type TicTacToe = {
  /** Nine cells, row by row from the top; '' is empty. */
  cells: readonly ('' | Mark)[]
  /** Index of the highlighted cell. */
  cursor: number
  turn: Mark
  /** The mark the person plays; X always moves first. */
  player: Mark
  level: 'easy' | 'hard'
  winner: Mark | 'draw' | null
  /** The winning three cells, else empty. */
  line: readonly number[]
  /** Games finished, kept across sessions. */
  tally: { wins: number; losses: number; draws: number }
}

/** One cell of Tic-Tac-Go's tile layer: empty, a fixed wall, or an X or O tile. The player is tracked apart. */
export type TtgCell = '' | 'W' | 'X' | 'O'

export type TicTacGo = {
  /** Zero-based index of the level being played. */
  level: number
  /** The level's tile layer, row by row from the top; empty until a game has been started. */
  cells: readonly TtgCell[]
  /** Board index of the player, an O with eyes. */
  player: number
  /** Every state before a move, oldest first; undo pops the last. */
  history: readonly { cells: readonly TtgCell[]; player: number }[]
  moves: number
  status: 'playing' | 'won' | 'lost'
  /** Per level, whether it has been solved; kept across sessions. */
  solved: readonly boolean[]
  /** Per level, the fewest moves of a solve, else null; kept across sessions. */
  best: readonly (number | null)[]
}

declare module 'claude-code' {
  interface PluginState {
    play: {
      game2048: Shaped<Game>
      hint2048: Shaped<Hint>
      tetris: Shaped<Tetris>
      snake: Shaped<Snake>
      bounce: Shaped<Bounce>
      pong: Shaped<Pong>
      sudoku: Shaped<Sudoku>
      tictactoe: Shaped<TicTacToe>
      tictacgo: Shaped<TicTacGo>
    }
  }
}
