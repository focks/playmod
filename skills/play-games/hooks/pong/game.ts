import type { Pong } from '../../types'

export const COLUMNS = 32
export const ROWS = 16
export const PADDLE_HEIGHT = 4
export const PLAYER_COLUMN = 1
export const COMPUTER_COLUMN = COLUMNS - 2
export const WIN_SCORE = 7
/** Fixed step between ball moves. */
export const STEP_MS = 70
/** Rows the pane spends on the score line, status, two button rows and the gaps between. */
const CHROME = 9
const LOW_PADDLE = ROWS - PADDLE_HEIGHT
/** Rows below a paddle's top where a served ball starts. */
const SERVE_OFFSET = PADDLE_HEIGHT / 2

export const FIELD_COLOR = '#0b0f14'
export const NET_COLOR = '#2d3436'
export const PADDLE_COLOR = '#ecf0f1'
export const BALL_COLOR = '#fdcb6e'

type Ball = Pong['ball']
type Side = Pong['server']
type Run = { color: string; length: number }

const clampPaddle = (top: number): number => Math.max(0, Math.min(LOW_PADDLE, top))

/** The ball resting beside `side`'s paddle, whose top row is `top`. */
const servingBall = (side: Side, top: number): Ball =>
  side === 'player'
    ? { x: PLAYER_COLUMN + 1, y: top + SERVE_OFFSET, dx: 1, dy: -1 }
    : { x: COMPUTER_COLUMN - 1, y: top + SERVE_OFFSET, dx: -1, dy: -1 }

/** Serves alternate between up and down as points are played. */
const serveDy = (game: Pong): number => ((game.playerScore + game.computerScore) % 2 === 0 ? -1 : 1)

export function newPong(wins: number): Pong {
  const top = (ROWS - PADDLE_HEIGHT) / 2
  return {
    player: top, computer: top, ball: servingBall('player', top),
    playerScore: 0, computerScore: 0, isServing: true, server: 'player',
    wins, isOver: false, isPaused: false,
  }
}

/** Move the player's paddle by `step` rows; a ball waiting on it rides along. */
export function movePlayer(game: Pong, step: number): Pong {
  if (game.isOver || game.isPaused) return game
  const player = clampPaddle(game.player + step)
  if (player === game.player) return game
  const rides = game.isServing && game.server === 'player'
  return { ...game, player, ball: rides ? servingBall('player', player) : game.ball }
}

/** The player sends a waiting ball toward the computer. */
export function serve(game: Pong): Pong {
  if (game.isOver || game.isPaused || !game.isServing || game.server !== 'player') return game
  return { ...game, isServing: false, ball: { ...game.ball, dx: 1, dy: serveDy(game) } }
}

export const togglePause = (game: Pong): Pong =>
  game.isOver ? game : { ...game, isPaused: !game.isPaused }

/** Top and bottom paddle cells send the ball up and down; the middle two keep its course. */
function bounceOffPaddle(dy: number, offset: number): number {
  if (offset === 0) return -1
  return offset === PADDLE_HEIGHT - 1 ? 1 : dy
}

/**
 * The computer follows a ball coming toward it, one row at most and only when
 * the ball sits on an even column, so it moves every other tick and a steep
 * ball outruns it.
 */
function moveComputer(game: Pong): number {
  const { x, y, dx } = game.ball
  if (dx <= 0 || x % 2 !== 0) return game.computer
  if (y < game.computer) return game.computer - 1
  if (y >= game.computer + PADDLE_HEIGHT) return game.computer + 1
  return game.computer
}

function scorePoint(game: Pong, scorer: Side): Pong {
  const loser: Side = scorer === 'player' ? 'computer' : 'player'
  const playerScore = game.playerScore + (scorer === 'player' ? 1 : 0)
  const computerScore = game.computerScore + (scorer === 'computer' ? 1 : 0)
  const isOver = playerScore >= WIN_SCORE || computerScore >= WIN_SCORE
  const wins = isOver && scorer === 'player' ? game.wins + 1 : game.wins
  return {
    ...game, playerScore, computerScore, wins, isOver, isServing: true, server: loser,
    ball: servingBall(loser, loser === 'player' ? game.player : game.computer),
  }
}

/** One step: the computer paddle, then the ball against the walls, paddles and edges. */
export function tick(game: Pong): Pong {
  if (game.isOver || game.isPaused) return game
  if (game.isServing) {
    if (game.server === 'player') return game
    return { ...game, isServing: false, ball: { ...game.ball, dx: -1, dy: serveDy(game) } }
  }
  const computer = moveComputer(game)
  const { x, y } = game.ball
  const dy = y + game.ball.dy < 0 || y + game.ball.dy >= ROWS ? -game.ball.dy : game.ball.dy
  const nx = x + game.ball.dx
  const ny = y + dy
  const stepped = { ...game, computer }
  if (nx <= 0) return scorePoint(stepped, 'computer')
  if (nx >= COLUMNS - 1) return scorePoint(stepped, 'player')
  const hitsPlayer = nx === PLAYER_COLUMN && ny >= game.player && ny < game.player + PADDLE_HEIGHT
  if (hitsPlayer) {
    // The ball stays in front of the paddle rather than drawing over it.
    return { ...stepped, ball: { x, y: ny, dx: 1, dy: bounceOffPaddle(dy, ny - game.player) } }
  }
  const hitsComputer = nx === COMPUTER_COLUMN && ny >= computer && ny < computer + PADDLE_HEIGHT
  if (hitsComputer) {
    return { ...stepped, ball: { x, y: ny, dx: -1, dy: bounceOffPaddle(dy, ny - computer) } }
  }
  return { ...stepped, ball: { x: nx, y: ny, dx: game.ball.dx, dy } }
}

/** Cells are 2k columns by k rows; the largest k that fits, at least 1. */
export const cellScale = (bodyColumns: number, bodyRows: number): number =>
  Math.max(1, Math.min(
    Math.floor(bodyColumns / (2 * COLUMNS)),
    Math.floor((bodyRows - CHROME) / ROWS),
  ))

const inPaddle = (row: number, top: number): boolean => row >= top && row < top + PADDLE_HEIGHT

function cellColor(game: Pong, col: number, row: number): string {
  if (game.ball.x === col && game.ball.y === row) return BALL_COLOR
  if (col === PLAYER_COLUMN && inPaddle(row, game.player)) return PADDLE_COLOR
  if (col === COMPUTER_COLUMN && inPaddle(row, game.computer)) return PADDLE_COLOR
  const isNet = (col === COLUMNS / 2 - 1 || col === COLUMNS / 2) && row % 2 === 0
  return isNet ? NET_COLOR : FIELD_COLOR
}

/** Merge adjacent cells into color runs instead of rendering 512 cell widgets. */
export function boardRuns(game: Pong): Run[][] {
  return Array.from({ length: ROWS }, (_, row) => {
    const runs: Run[] = []
    for (let col = 0; col < COLUMNS; col += 1) {
      const color = cellColor(game, col, row)
      const last = runs[runs.length - 1]
      if (last?.color === color) last.length += 1
      else runs.push({ color, length: 1 })
    }
    return runs
  })
}
