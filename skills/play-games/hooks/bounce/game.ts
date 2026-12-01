import type { Bounce } from '../../types'

export const COLUMNS = 24
export const ROWS = 18
export const BRICK_ROWS = 5
export const BRICK_COLS = 12
export const BRICK_WIDTH = 2
export const FIRST_BRICK_ROW = 2
export const PADDLE_WIDTH = 5
export const PADDLE_ROW = ROWS - 1
const START_LIVES = 3
/** Rows the pane spends on the score line, status, two button rows and the gaps between. */
const CHROME = 9

const BRICK_COLORS = ['#e74c3c', '#e67e22', '#f1c40f', '#2ecc71', '#3498db'] as const
// A darker shade of each row's color for every other brick, so neighbours read as separate bricks.
const BRICK_SHADES = ['#a93226', '#b9560f', '#b7950b', '#1e8449', '#1f618d'] as const
const BRICK_POINTS = [50, 40, 30, 20, 10] as const

export const EMPTY_COLOR = '#14181f'
export const PADDLE_COLOR = '#ecf0f1'
export const BALL_COLOR = '#ffffff'

type Ball = Bounce['ball']
type Run = { color: string; length: number }

export const brickColor = (brickRow: number, brickCol = 0): string =>
  (brickCol % 2 === 0 ? BRICK_COLORS : BRICK_SHADES)[brickRow]!

const fullBricks = (): readonly boolean[] => Array<boolean>(BRICK_ROWS * BRICK_COLS).fill(true)
const centeredPaddle = (): number => Math.floor((COLUMNS - PADDLE_WIDTH) / 2)
const servingBall = (paddle: number): Ball => ({
  x: paddle + Math.floor(PADDLE_WIDTH / 2), y: PADDLE_ROW - 1, dx: 1, dy: -1,
})

export function newBounce(best: number): Bounce {
  const paddle = centeredPaddle()
  return {
    bricks: fullBricks(), paddle, ball: servingBall(paddle), isServing: true,
    score: 0, best, lives: START_LIVES, level: 1, isOver: false, isPaused: false,
  }
}

/** Move the paddle by `step` cells; a serving ball rides along. */
export function movePaddle(game: Bounce, step: number): Bounce {
  if (game.isOver || game.isPaused) return game
  const paddle = Math.max(0, Math.min(COLUMNS - PADDLE_WIDTH, game.paddle + step))
  if (paddle === game.paddle) return game
  return { ...game, paddle, ball: game.isServing ? servingBall(paddle) : game.ball }
}

export function launch(game: Bounce): Bounce {
  if (game.isOver || game.isPaused || !game.isServing) return game
  return { ...game, isServing: false, ball: { ...game.ball, dx: 1, dy: -1 } }
}

export const togglePause = (game: Bounce): Bounce =>
  game.isOver ? game : { ...game, isPaused: !game.isPaused }

/** Index of the standing brick covering board cell (x, y), or -1. */
function brickAt(bricks: readonly boolean[], x: number, y: number): number {
  const row = y - FIRST_BRICK_ROW
  if (row < 0 || row >= BRICK_ROWS || x < 0 || x >= COLUMNS) return -1
  const index = row * BRICK_COLS + Math.floor(x / BRICK_WIDTH)
  return bricks[index] ? index : -1
}

/** Left two paddle cells send the ball left, right two send it right, the middle keeps its course. */
function bounceOffPaddle(dx: number, offset: number): number {
  if (offset < 2) return -1
  return offset > 2 ? 1 : dx
}

function loseLife(game: Bounce): Bounce {
  const lives = game.lives - 1
  return { ...game, lives, isOver: lives <= 0, isServing: true, ball: servingBall(game.paddle) }
}

function breakBrick(game: Bounce, index: number, ball: Ball): Bounce {
  const bricks = game.bricks.map((standing, i) => (i === index ? false : standing))
  const score = game.score + BRICK_POINTS[Math.floor(index / BRICK_COLS)]!
  const next = { ...game, score, best: Math.max(game.best, score) }
  if (bricks.some(Boolean)) return { ...next, bricks, ball: { ...ball, dy: -ball.dy } }
  return {
    ...next, bricks: fullBricks(), level: game.level + 1, isServing: true,
    ball: servingBall(game.paddle),
  }
}

/** One ball step: walls, bricks and the paddle in that order of precedence. */
export function tick(game: Bounce): Bounce {
  if (game.isOver || game.isPaused || game.isServing) return game
  const { x, y } = game.ball
  const dx = x + game.ball.dx < 0 || x + game.ball.dx >= COLUMNS ? -game.ball.dx : game.ball.dx
  const dy = y + game.ball.dy < 0 ? -game.ball.dy : game.ball.dy
  const tx = x + dx
  const ty = y + dy
  const brick = brickAt(game.bricks, tx, ty)
  if (brick >= 0) return breakBrick(game, brick, { x, y, dx, dy })
  if (ty >= ROWS) return loseLife(game)
  const offset = tx - game.paddle
  if (ty === PADDLE_ROW && offset >= 0 && offset < PADDLE_WIDTH) {
    return { ...game, ball: { x: tx, y, dx: bounceOffPaddle(dx, offset), dy: -1 } }
  }
  return { ...game, ball: { x: tx, y: ty, dx, dy } }
}

export const stepMs = (level: number): number => Math.max(45, 110 - (level - 1) * 10)

/** Cells are 2k columns by k rows; the largest k that fits, at least 1. */
export const cellScale = (bodyColumns: number, bodyRows: number): number =>
  Math.max(1, Math.min(
    Math.floor(bodyColumns / (2 * COLUMNS)),
    Math.floor((bodyRows - CHROME) / ROWS),
  ))

/** Merge adjacent cells into color runs instead of rendering 432 cell widgets. */
export function boardRuns(game: Bounce): Run[][] {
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

function cellColor(game: Bounce, col: number, row: number): string {
  if (game.ball.x === col && game.ball.y === row) return BALL_COLOR
  if (row === PADDLE_ROW && col >= game.paddle && col < game.paddle + PADDLE_WIDTH) return PADDLE_COLOR
  const brick = brickAt(game.bricks, col, row)
  return brick >= 0 ? brickColor(row - FIRST_BRICK_ROW, brick % BRICK_COLS) : EMPTY_COLOR
}
