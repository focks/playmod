import { expect, test } from 'claude-code/testing'

import { LEVELS, parseLevel } from '../hooks/tictacgo/levels'
import { lines, loadLevel, newTicTacGo, step } from '../hooks/tictacgo/game'
import { solve } from '../hooks/tictacgo/solver'

const solutions = LEVELS.map(level => solve(level))

test('there are twelve levels with distinct short names', () => {
  expect(LEVELS).toHaveLength(12)
  expect(new Set(LEVELS.map(level => level.name)).size).toBe(12)
  for (const level of LEVELS) {
    expect(level.name.length).toBeGreaterThan(0)
    expect(level.name.length).toBeLessThanOrEqual(16)
  }
})

test('every level is rectangular, has one player and only known characters', () => {
  for (const level of LEVELS) {
    const width = level.rows[0]!.length
    expect(width).toBeGreaterThanOrEqual(3)
    expect(level.rows.length).toBeGreaterThanOrEqual(3)
    expect(level.rows.every(row => row.length === width)).toBe(true)
    const text = level.rows.join('')
    expect(text).toMatch(/^[#.XO@]+$/)
    expect(text.split('@')).toHaveLength(2)
    expect(parseLevel(level).cells).toHaveLength(text.length)
  }
})

test('no level starts won or lost', () => {
  LEVELS.forEach((level, index) => {
    const { width, height, cells, player } = parseLevel(level)
    expect(lines(cells, width, height, player)).toEqual({ oLine: null, xLine: null })
    expect(loadLevel(newTicTacGo(LEVELS.length), index).status).toBe('playing')
  })
})

test('every level is solvable by the solver', () => {
  solutions.forEach(solution => {
    expect(solution).not.toBeNull()
    expect(solution!.length).toBeGreaterThan(0)
  })
})

test('each stored par equals the solver minimum', () => {
  LEVELS.forEach((level, index) => {
    expect(level.par).toBe(solutions[index]!.length)
  })
})

test("replaying the solver's moves through step wins, and one move fewer does not", () => {
  LEVELS.forEach((level, index) => {
    const moves = solutions[index]!
    const start = loadLevel(newTicTacGo(LEVELS.length), index)
    const end = moves.reduce((game, move) => step(game, move), start)
    expect(end.status).toBe('won')
    expect(end.moves).toBe(level.par)
    expect(end.best[index]).toBe(level.par)
    const before = moves.slice(0, -1).reduce((game, move) => step(game, move), start)
    expect(before.status).toBe('playing')
  })
})

test('difficulty rises from a 1 to 3 move opener to a 20+ move finale', () => {
  const pars = LEVELS.map(level => level.par)
  expect(pars[0]).toBeLessThanOrEqual(3)
  expect(pars[11]).toBeGreaterThanOrEqual(20)
  const mean = (values: readonly number[]) => values.reduce((a, b) => a + b, 0) / values.length
  expect(mean(pars.slice(0, 4))).toBeLessThan(mean(pars.slice(4, 8)))
  expect(mean(pars.slice(4, 8))).toBeLessThan(mean(pars.slice(8, 12)))
  pars.forEach((par, i) => {
    if (i >= 2) expect(par).toBeGreaterThanOrEqual(pars[i - 2]!)
  })
})

test('the set mixes walls, decoy Xs and a level where the player is the middle of the line', () => {
  expect(LEVELS.some(level => level.rows.join('').includes('#'))).toBe(true)
  expect(LEVELS.filter(level => level.rows.join('').split('X').length - 1 >= 3).length).toBeGreaterThanOrEqual(4)
  const middle = LEVELS.some((level, index) => {
    const { width, height, cells } = parseLevel(level)
    const end = solutions[index]!.reduce((game, move) => step(game, move),
      loadLevel(newTicTacGo(LEVELS.length), index))
    const line = lines(end.cells, width, height, end.player).oLine ?? []
    return cells.length > 0 && line.length >= 3 && line.indexOf(end.player) > 0 && line.indexOf(end.player) < line.length - 1
  })
  expect(middle).toBe(true)
})
