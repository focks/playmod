import { expect, test } from 'claude-code/testing'
import type { Pong } from '../types'
import {
  boardRuns, cellScale, COLUMNS, movePlayer, newPong, PADDLE_HEIGHT, ROWS, serve, tick,
  togglePause, WIN_SCORE,
} from '../hooks/pong/game'

const base = (wins = 0): Pong => newPong(wins)
const playing = (ball: Pong['ball'], extra: Partial<Pong> = {}): Pong => ({
  ...base(), isServing: false, ball, ...extra,
})
const colorsOf = (game: Pong, row: number): string[] =>
  boardRuns(game)[row]!.flatMap(run => Array<string>(run.length).fill(run.color))

test('a new game serves from the player paddle center, waiting', () => {
  const game = newPong(3)
  expect(game.wins).toBe(3)
  expect(game.playerScore).toBe(0)
  expect(game.computerScore).toBe(0)
  expect(game.isServing).toBe(true)
  expect(game.server).toBe('player')
  expect(game.player).toBe(Math.floor((ROWS - PADDLE_HEIGHT) / 2))
  expect(game.computer).toBe(game.player)
  expect(game.ball.x).toBe(2)
  expect(game.ball.y).toBe(game.player + 2)
  expect(tick(game)).toBe(game)
})

test('the top and bottom walls reflect the ball', () => {
  expect(tick(playing({ x: 10, y: 0, dx: 1, dy: -1 })).ball).toEqual({ x: 11, y: 1, dx: 1, dy: 1 })
  expect(tick(playing({ x: 10, y: 15, dx: -1, dy: 1 })).ball).toEqual({ x: 9, y: 14, dx: -1, dy: -1 })
})

test('the player paddle zones set dy: top up, bottom down, middle keeps it', () => {
  const hit = (y: number, dy: number) =>
    tick(playing({ x: 2, y, dx: -1, dy }, { player: 5 })).ball
  expect(hit(5, 0)).toEqual({ x: 2, y: 5, dx: 1, dy: -1 })
  expect(hit(8, 0)).toEqual({ x: 2, y: 8, dx: 1, dy: 1 })
  expect(hit(6, 0)).toEqual({ x: 2, y: 6, dx: 1, dy: 0 })
  expect(hit(7, 0)).toEqual({ x: 2, y: 7, dx: 1, dy: 0 })
  expect(hit(5, 1)).toEqual({ x: 2, y: 6, dx: 1, dy: 1 })
  expect(hit(8, -1)).toEqual({ x: 2, y: 7, dx: 1, dy: -1 })
})

test('the computer paddle reflects the ball the same way', () => {
  const hit = (y: number, dy: number) =>
    tick(playing({ x: 29, y, dx: 1, dy }, { computer: 5 })).ball
  expect(hit(5, 0)).toEqual({ x: 29, y: 5, dx: -1, dy: -1 })
  expect(hit(8, 0)).toEqual({ x: 29, y: 8, dx: -1, dy: 1 })
  expect(hit(6, 0)).toEqual({ x: 29, y: 6, dx: -1, dy: 0 })
})

test('a ball that passes the player scores for the computer, who is served to by the player', () => {
  const game = playing({ x: 2, y: 10, dx: -1, dy: 0 }, { player: 0 })
  const near = tick(game)
  expect(near.ball.x).toBe(1)
  expect(near.computerScore).toBe(0)
  const scored = tick(near)
  expect(scored.computerScore).toBe(1)
  expect(scored.playerScore).toBe(0)
  expect(scored.isServing).toBe(true)
  expect(scored.server).toBe('player')
  expect(scored.ball).toMatchObject({ x: 2, y: scored.player + 2 })
  expect(game.computerScore).toBe(0)
})

test('a ball that passes the computer scores for the player, and the computer serves', () => {
  const scored = tick(playing({ x: 30, y: 10, dx: 1, dy: 0 }, { computer: 0 }))
  expect(scored.playerScore).toBe(1)
  expect(scored.computerScore).toBe(0)
  expect(scored.isServing).toBe(true)
  expect(scored.server).toBe('computer')
  expect(scored.ball).toMatchObject({ x: 29, y: scored.computer + 2 })
})

test('seven points end the game; a player win adds one to wins and everything then returns the same object', () => {
  expect(WIN_SCORE).toBe(7)
  const won = tick(playing({ x: 30, y: 10, dx: 1, dy: 0 }, { computer: 0, playerScore: 6, wins: 2 }))
  expect(won.isOver).toBe(true)
  expect(won.playerScore).toBe(7)
  expect(won.wins).toBe(3)
  for (const after of [tick(won), movePlayer(won, 1), serve(won), togglePause(won)]) {
    expect(after).toBe(won)
  }
  const lost = tick(playing({ x: 1, y: 10, dx: -1, dy: 0 }, { player: 0, computerScore: 6, wins: 2 }))
  expect(lost.isOver).toBe(true)
  expect(lost.computerScore).toBe(7)
  expect(lost.wins).toBe(2)
  expect(tick(lost)).toBe(lost)
})

test('the computer steps one row toward an incoming ball, on every other tick only', () => {
  const step = (x: number, y: number, dx: number, computer = 6) =>
    tick(playing({ x, y, dx, dy: 0 }, { computer })).computer
  expect(step(10, 0, 1)).toBe(5)
  expect(step(10, 15, 1)).toBe(7)
  // Odd columns: the computer rests.
  expect(step(11, 0, 1)).toBe(6)
  expect(step(11, 15, 1)).toBe(6)
  // A ball already level with the paddle needs no move.
  expect(step(10, 8, 1)).toBe(6)
  expect(step(10, 6, 1)).toBe(6)
  // A ball moving away is ignored.
  expect(step(10, 0, -1)).toBe(6)
  expect(step(10, 15, -1)).toBe(6)
  // The paddle stays on the field.
  expect(step(10, 0, 1, 0)).toBe(0)
  expect(step(10, 15, 1, 12)).toBe(12)
})

test('a ball slanting faster than the computer can follow gets past it', () => {
  let game = playing({ x: 3, y: 0, dx: 1, dy: 1 }, { computer: 0 })
  while (game.computerScore + game.playerScore === 0) game = tick(game)
  expect(game.playerScore).toBe(1)
})

test('the computer serves by itself on the next tick', () => {
  const waiting: Pong = { ...base(), server: 'computer', ball: { x: 29, y: 8, dx: -1, dy: 0 } }
  const served = tick(waiting)
  expect(served.isServing).toBe(false)
  expect(served.ball.x).toBe(29)
  expect(served.ball.dx).toBe(-1)
  expect(Math.abs(served.ball.dy)).toBe(1)
  expect(tick(served).ball.x).toBe(28)
  expect(waiting.isServing).toBe(true)
})

test('a serve waits for the player when the player is the server', () => {
  const game = base()
  expect(tick(game)).toBe(game)
})

test('a serving ball rides the player paddle; movePlayer clamps to the field', () => {
  const game = base()
  const up = movePlayer(game, -1)
  expect(up.player).toBe(game.player - 1)
  expect(up.ball.y).toBe(up.player + 2)
  expect(up.ball.x).toBe(2)
  const top = movePlayer(game, -100)
  expect(top.player).toBe(0)
  expect(movePlayer(top, -1)).toBe(top)
  const bottom = movePlayer(game, 100)
  expect(bottom.player).toBe(ROWS - PADDLE_HEIGHT)
  expect(movePlayer(bottom, 1)).toBe(bottom)
  const live = playing({ x: 9, y: 4, dx: 1, dy: 1 })
  expect(movePlayer(live, 1).ball).toEqual(live.ball)
  const computerServes: Pong = { ...base(), server: 'computer', ball: { x: 29, y: 8, dx: -1, dy: 0 } }
  expect(movePlayer(computerServes, 1).ball).toEqual(computerServes.ball)
})

test('serve sends the ball to the computer, alternating dy, once', () => {
  const first = serve(base())
  expect(first.isServing).toBe(false)
  expect(first.ball).toMatchObject({ x: 2, dx: 1, dy: -1 })
  expect(serve(first)).toBe(first)
  const second = serve({ ...base(), playerScore: 1 })
  expect(second.ball.dy).toBe(1)
  const computerServes: Pong = { ...base(), server: 'computer', ball: { x: 29, y: 8, dx: -1, dy: 0 } }
  expect(serve(computerServes)).toBe(computerServes)
})

test('pause stops the ball and the paddle; resume restores them', () => {
  const live = playing({ x: 9, y: 4, dx: 1, dy: 1 })
  const paused = togglePause(live)
  expect(paused.isPaused).toBe(true)
  expect(tick(paused)).toBe(paused)
  expect(movePlayer(paused, 1)).toBe(paused)
  expect(serve(paused)).toBe(paused)
  expect(togglePause(paused).isPaused).toBe(false)
  expect(tick(live).ball).toEqual({ x: 10, y: 5, dx: 1, dy: 1 })
})

test('board scale', () => {
  expect(cellScale(60, 30)).toBe(1)
  expect(cellScale(88, 57)).toBe(1)
  expect(cellScale(120, 60)).toBe(1)
  expect(cellScale(128, 41)).toBe(2)
  expect(cellScale(140, 60)).toBe(2)
  expect(cellScale(10, 5)).toBe(1)
  expect(COLUMNS).toBe(32)
})

test('boardRuns draws the net, both paddles and the ball', () => {
  const game: Pong = { ...base(), player: 4, computer: 8, ball: { x: 10, y: 5, dx: 1, dy: 0 }, isServing: false }
  const runs = boardRuns(game)
  expect(runs).toHaveLength(ROWS)
  expect(runs.every(row => row.reduce((sum, run) => sum + run.length, 0) === COLUMNS)).toBe(true)
  const even = colorsOf(game, 0)
  expect(even[15]).toBe('#2d3436')
  expect(even[16]).toBe('#2d3436')
  expect(even[14]).toBe('#0b0f14')
  const odd = colorsOf(game, 1)
  expect(odd[15]).toBe('#0b0f14')
  expect(odd[16]).toBe('#0b0f14')
  for (const row of [4, 5, 6, 7]) expect(colorsOf(game, row)[1]).toBe('#ecf0f1')
  expect(colorsOf(game, 3)[1]).toBe('#0b0f14')
  expect(colorsOf(game, 8)[1]).toBe('#0b0f14')
  for (const row of [8, 9, 10, 11]) expect(colorsOf(game, row)[30]).toBe('#ecf0f1')
  expect(colorsOf(game, 5)[10]).toBe('#fdcb6e')
  expect(colorsOf(game, 5).filter(color => color === '#fdcb6e')).toHaveLength(1)
  expect(runs[0]!.every((run, i) => i === 0 || run.color !== runs[0]![i - 1]!.color)).toBe(true)
})
