import { expect, test } from 'claude-code/testing'

import type { Direction } from '../types'
import type { Level } from '../hooks/tictacgo/levels'
import { parseLevel } from '../hooks/tictacgo/levels'
import {
  loadLevel, lines, newTicTacGo, nextLevel, previousLevel, reset, step, undo,
} from '../hooks/tictacgo/game'

const level = (name: string, ...rows: string[]): Level => ({ name, rows, par: 0 })
const KEYS: Record<string, Direction> = { u: 'up', d: 'down', l: 'left', r: 'right' }

/** Plays a custom level from the start through a string of u, d, l, r moves. */
function play(rows: readonly string[], moves = '') {
  const levels = [level('t', ...rows)]
  const start = loadLevel(newTicTacGo(1), 0, levels)
  const end = [...moves].reduce((game, key) => step(game, KEYS[key]!, levels), start)
  return { levels, start, end }
}

test('a step moves the player one cell and counts a move', () => {
  const { start, end } = play(['@...'], 'r')
  expect(start.player).toBe(0)
  expect(end.player).toBe(1)
  expect(end.moves).toBe(1)
  expect(end.history).toHaveLength(1)
  expect(end.status).toBe('playing')
})

test('walking into a tile pushes it one cell', () => {
  const { end } = play(['@X..'], 'r')
  expect(end.player).toBe(1)
  expect(end.cells).toEqual(['', '', 'X', ''])
  const o = play(['..@O.'], 'r').end
  expect(o.cells[4]).toBe('O')
  expect(o.player).toBe(3)
})

test('a push is blocked by a wall, the edge or a second tile, and nothing moves', () => {
  for (const rows of [['@X#.'], ['@X'], ['@XO.'], ['@XX.']]) {
    const { start, end } = play(rows, 'r')
    expect(end).toBe(start)
    expect(end.moves).toBe(0)
  }
  const vertical = play(['@', 'O', '#'], 'd')
  expect(vertical.end).toBe(vertical.start)
})

test('there is no pulling: stepping away leaves the tile behind', () => {
  const { end } = play(['.X@.'], 'r')
  expect(end.cells).toEqual(['', 'X', '', ''])
  expect(end.player).toBe(3)
})

test('walls and the edge stop the player without counting a move', () => {
  const wall = play(['@#.'], 'r')
  expect(wall.end).toBe(wall.start)
  const edge = play(['@.'], 'l')
  expect(edge.end).toBe(edge.start)
  expect(edge.end.moves).toBe(0)
  expect(edge.end.history).toHaveLength(0)
})

test('three Os in a row win, with the player counting as one', () => {
  const horizontal = play(['@.OO'], 'r').end
  expect(horizontal.status).toBe('won')
  expect(lines(horizontal.cells, 4, 1, horizontal.player).oLine).toEqual([1, 2, 3])
  // The player is the middle of the line.
  const middle = play(['O.O', '.@.'], 'u').end
  expect(middle.status).toBe('won')
  expect(lines(middle.cells, 3, 2, middle.player).oLine).toEqual([0, 1, 2])
})

test('three Os in a column win', () => {
  const { end } = play(['O', 'O', '.', '@'], 'u')
  expect(end.status).toBe('won')
})

test('four Os in a line still win and the whole run is reported', () => {
  const { end } = play(['@.OOO'], 'r')
  expect(end.status).toBe('won')
  expect(lines(end.cells, 5, 1, end.player).oLine).toEqual([1, 2, 3, 4])
})

test('a diagonal of Os does not win', () => {
  const { end } = play(['O..', '..@', '..O'], 'l')
  expect(end.player).toBe(4)
  expect(end.status).toBe('playing')
  expect(lines(end.cells, 3, 3, end.player)).toEqual({ oLine: null, xLine: null })
})

test('two Os without the player do not win, and a wall breaks a run', () => {
  expect(play(['@.OO'], '').end.status).toBe('playing')
  const broken = play(['O#O', '.@.'], 'u')
  expect(broken.end).toBe(broken.start)
  expect(lines(['O', 'W', 'O', 'O'], 1, 4, 99).oLine).toBeNull()
})

test('three Xs in a line lose', () => {
  const { end } = play(['@X.XX'], 'r')
  expect(end.status).toBe('lost')
  expect(lines(end.cells, 5, 1, end.player).xLine).toEqual([2, 3, 4])
})

test('a move that makes an O line and an X line is a loss', () => {
  const { end } = play(['.@.', 'OXO', 'X.X'], 'd')
  const found = lines(end.cells, 3, 3, end.player)
  expect(found.oLine).not.toBeNull()
  expect(found.xLine).not.toBeNull()
  expect(end.status).toBe('lost')
})

test('a won or lost board is frozen until undo, reset or another level', () => {
  const won = play(['@.OO', '....'], 'r')
  expect(won.end.status).toBe('won')
  for (const key of 'udlr') {
    expect(step(won.end, KEYS[key]!, won.levels)).toBe(won.end)
  }
  const lost = play(['@X.XX', '.....'], 'r')
  expect(lost.end.status).toBe('lost')
  for (const key of 'udlr') {
    expect(step(lost.end, KEYS[key]!, lost.levels)).toBe(lost.end)
  }
})

test('undo reverts one move, including a winning and a losing move', () => {
  const won = play(['@.OO', '....'], 'dr')
  expect(won.end.status).toBe('playing')
  const finished = step(won.end, 'up', won.levels)
  expect(finished.status).toBe('won')
  const back = undo(finished)
  expect(back.status).toBe('playing')
  expect(back.moves).toBe(2)
  expect(back).toMatchObject({ cells: won.end.cells, player: won.end.player })
  expect(undo(undo(back))).toMatchObject({ cells: won.start.cells, player: won.start.player, moves: 0 })

  const lost = play(['@X.XX'], 'r')
  const undone = undo(lost.end)
  expect(undone.status).toBe('playing')
  expect(undone.cells).toEqual(lost.start.cells)
  expect(undone.player).toBe(0)
})

test('undo with nothing to undo returns the same game', () => {
  const { start } = play(['@.'])
  expect(undo(start)).toBe(start)
})

test('reset returns to the level start and keeps progress', () => {
  const levels = [level('t', '@.OO', '....')]
  const won = (['down', 'right', 'up'] as const).reduce((game, d) => step(game, d, levels),
    loadLevel(newTicTacGo(1), 0, levels))
  expect(won.status).toBe('won')
  const fresh = reset(won, levels)
  expect(fresh).toMatchObject({ status: 'playing', moves: 0, player: 0, level: 0 })
  expect(fresh.history).toHaveLength(0)
  expect(fresh.solved).toEqual([true])
  expect(fresh.best).toEqual([3])
})

test('winning records the level as solved and keeps the fewest moves', () => {
  const levels = [level('t', '@.OO', '....')]
  const solve = (path: readonly Direction[]) =>
    path.reduce((game, d) => step(game, d, levels), loadLevel(newTicTacGo(1), 0, levels))
  const slow = solve(['down', 'right', 'up'])
  expect(slow.solved).toEqual([true])
  expect(slow.best).toEqual([3])
  const fast = solve(['right'])
  const fastWin = step(loadLevel(slow, 0, levels), 'right', levels)
  expect(fast.best).toEqual([1])
  expect(fastWin.best).toEqual([1])
  const slowAgain = (['down', 'right', 'up'] as const).reduce(
    (game, d) => step(game, d, levels), loadLevel(fastWin, 0, levels))
  expect(slowAgain.best).toEqual([1])
  expect(newTicTacGo(1).solved).toEqual([false])
  expect(newTicTacGo(1).best).toEqual([null])
})

test('a loss records nothing', () => {
  const { end } = play(['@X.XX'], 'r')
  expect(end.solved).toEqual([false])
  expect(end.best).toEqual([null])
})

test('level navigation clamps, restarts the level and keeps progress', () => {
  const levels = [level('a', '@.OO'), level('b', '@..'), level('c', '@X.')]
  const base = loadLevel(newTicTacGo(3), 0, levels)
  expect(base.level).toBe(0)
  const won = step(base, 'right', levels)
  expect(won.status).toBe('won')
  const two = nextLevel(won, levels)
  expect(two).toMatchObject({ level: 1, moves: 0, status: 'playing', player: 0 })
  expect(two.cells).toEqual(['', '', ''])
  expect(two.solved).toEqual([true, false, false])
  const three = nextLevel(two, levels)
  expect(three.level).toBe(2)
  expect(nextLevel(three, levels)).toBe(three)
  expect(previousLevel(three, levels).level).toBe(1)
  expect(previousLevel(base, levels)).toBe(base)
  expect(loadLevel(base, 99, levels).level).toBe(2)
  expect(loadLevel(base, -4, levels).level).toBe(0)
  expect(previousLevel(three, levels).best).toEqual([1, null, null])
})

test('steps never mutate the previous state', () => {
  const { start } = play(['@X..'])
  const frozen = JSON.stringify(start)
  const levels = [level('t', '@X..')]
  step(start, 'right', levels)
  expect(JSON.stringify(start)).toBe(frozen)
})

test('parseLevel reads walls, tiles and the player', () => {
  const parsed = parseLevel(level('t', '#.X', 'O@.'))
  expect(parsed).toEqual({ width: 3, height: 2, cells: ['W', '', 'X', 'O', '', ''], player: 4 })
})
