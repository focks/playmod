import type { Direction, TtgCell } from '../../types'
import { applyMove, lines } from './game'
import { parseLevel } from './levels'
import type { Level } from './levels'

export type Move = Direction

/** The most states the search visits before it gives up. */
export const STATE_CAP = 200_000
const DIRECTIONS: readonly Direction[] = ['up', 'down', 'left', 'right']

/**
 * A shortest winning move list for a level, found breadth first over
 * (player, tiles) states; null when none exists within STATE_CAP states.
 * Boards that line up three Xs are dead ends. Used by tests, never in a render.
 */
export function solve(level: Level): Move[] | null {
  const { width, height, cells, player } = parseLevel(level)
  const key = (c: readonly TtgCell[], p: number): string => `${p}|${c.map(v => v || '.').join('')}`
  const parents = new Map<string, { from: string; move: Move } | null>([[key(cells, player), null]])
  let frontier: { cells: readonly TtgCell[]; player: number; key: string }[] =
    [{ cells, player, key: key(cells, player) }]
  while (frontier.length > 0 && parents.size <= STATE_CAP) {
    const next: typeof frontier = []
    for (const state of frontier) {
      for (const move of DIRECTIONS) {
        const moved = applyMove(state.cells, width, height, state.player, move)
        if (moved === null) continue
        const id = key(moved.cells, moved.player)
        if (parents.has(id)) continue
        parents.set(id, { from: state.key, move })
        const { oLine, xLine } = lines(moved.cells, width, height, moved.player)
        if (xLine !== null) continue
        if (oLine !== null) return pathTo(parents, id)
        next.push({ ...moved, key: id })
      }
    }
    frontier = next
  }
  return null
}

function pathTo(parents: ReadonlyMap<string, { from: string; move: Move } | null>, goal: string): Move[] {
  const path: Move[] = []
  let at = parents.get(goal)
  let id = goal
  while (at) {
    path.unshift(at.move)
    id = at.from
    at = parents.get(id)
  }
  return path
}
