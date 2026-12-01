export type Direction = 'up' | 'down' | 'left' | 'right'

/** A 4x4 board, row by row; 0 is an empty cell. */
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

declare module 'claude-code' {
  interface PluginState {
    playmod: {
      game2048: Shaped<Game>
      hint2048: Shaped<Hint>
      tetris: Shaped<Tetris>
    }
  }
}
