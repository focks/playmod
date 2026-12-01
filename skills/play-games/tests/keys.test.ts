import { expect, test } from 'claude-code/testing'

import { registerKeys } from '../hooks/keys'
import { register } from '../hooks/register'
import { LEVELS } from '../hooks/tictacgo/levels'
import { solve } from '../hooks/tictacgo/solver'

// The test kit raises no `ui.key`, so the key hooks are taken from
// `registerKeys` and called the way the engine calls them, on a `$` whose
// state, store and clock are kept in memory.
type Hook = (
  $: unknown,
  e: Record<string, unknown>,
  next: (e: unknown) => Promise<Record<string, never>>,
) => Promise<unknown>

type Ref = { plugin: string; key: string }

const capture = (install: (on: never) => void): Map<string, Hook> => {
  const hooks = new Map<string, Hook>()
  const on = (event: string, matcher: unknown, hook?: unknown) => {
    const m = (typeof matcher === 'object' && matcher !== null ? matcher : {}) as {
      key?: string
      requestId?: string
      command?: string
    }
    hooks.set([event, m.requestId ?? m.command ?? '', m.key ?? ''].join(':'), (hook ?? matcher) as Hook)
    return { catch: () => undefined }
  }
  install(on as never)
  return hooks
}

const memoryEngine = () => {
  const values = new Map<string, { value: unknown; version: number }>()
  const name = (ref: Ref) => `${ref.plugin}/${ref.key}`
  return {
    values,
    $: {
      state: {
        get: async (ref: Ref) => values.get(name(ref)) ?? { value: undefined, version: 0 },
        set: async (ref: Ref, value: unknown) => {
          const version = (values.get(name(ref))?.version ?? 0) + 1
          values.set(name(ref), { value, version })
          return { isSet: true, version }
        },
      },
      store: { get: async () => undefined, set: async () => undefined },
      command: { register: async () => undefined },
      clock: { every: () => ({ cancel: () => undefined }), now: async () => 0 },
      ui: { open: async () => ({ isPlaced: true }) },
    },
  }
}

const state = (values: Map<string, { value: unknown; version: number }>, key: string): string =>
  JSON.stringify(values.get(`play/${key}`)?.value)

// Lets the moves a key hook started unawaited finish.
const settle = async () => {
  for (let i = 0; i < 50; i += 1) {
    await Promise.resolve()
  }
}

async function started() {
  const engine = memoryEngine()
  const game = capture(on => register(on, {} as never))
  const next = async () => ({}) as Record<string, never>
  await game.get('session.start::')?.(engine.$, { cwd: '/' }, next)
  for (const command of ['tetris', 'snake', 'sudoku', 'bounce', 'pong', 'tictactoe', 'tictacgo']) {
    await game.get(`command.run:${command}:`)?.(engine.$, { command, args: '' }, next)
  }
  return engine
}

test('the arrow keys and space each have a hook on their pane', () => {
  const keys = [...capture(registerKeys).keys()].sort()
  expect(keys).toEqual([
    'ui.key:play-2048:down',
    'ui.key:play-2048:left',
    'ui.key:play-2048:right',
    'ui.key:play-2048:up',
    'ui.key:play-bounce:left',
    'ui.key:play-bounce:right',
    'ui.key:play-bounce:space',
    'ui.key:play-bounce:up',
    'ui.key:play-pong:down',
    'ui.key:play-pong:space',
    'ui.key:play-pong:up',
    'ui.key:play-snake:down',
    'ui.key:play-snake:left',
    'ui.key:play-snake:right',
    'ui.key:play-snake:up',
    'ui.key:play-sudoku:backspace',
    'ui.key:play-sudoku:delete',
    'ui.key:play-sudoku:down',
    'ui.key:play-sudoku:left',
    'ui.key:play-sudoku:right',
    'ui.key:play-sudoku:up',
    'ui.key:play-tetris:down',
    'ui.key:play-tetris:left',
    'ui.key:play-tetris:right',
    'ui.key:play-tetris:space',
    'ui.key:play-tetris:up',
    'ui.key:play-tictacgo:backspace',
    'ui.key:play-tictacgo:down',
    'ui.key:play-tictacgo:left',
    'ui.key:play-tictacgo:right',
    'ui.key:play-tictacgo:up',
    'ui.key:play-tictactoe:down',
    'ui.key:play-tictactoe:left',
    'ui.key:play-tictactoe:return',
    'ui.key:play-tictactoe:right',
    'ui.key:play-tictactoe:space',
    'ui.key:play-tictactoe:up',
  ])
})

test('arrows play 2048 and Tetris, and are taken so Left stays in the pane', async () => {
  const { $, values } = await started()
  const keys = capture(registerKeys)
  let passedOn = 0
  const next = async () => {
    passedOn += 1
    return {}
  }
  const press = (pane: string, key: string, extra: Record<string, unknown> = {}) =>
    keys.get(`ui.key:${pane}:${key}`)?.($, { key, component: 'Pane', requestId: pane, ...extra }, next)

  // Two tiles on a board: at least one of the four arrows always moves them.
  const board = state(values, 'game2048')
  for (const key of ['left', 'up', 'down', 'right']) {
    if (state(values, 'game2048') === board) {
      expect(await press('play-2048', key)).toEqual({})
      await settle()
    }
  }
  expect(state(values, 'game2048')).not.toBe(board)

  const tetris = state(values, 'tetris')
  expect(await press('play-tetris', 'space')).toEqual({})
  await settle()
  expect(state(values, 'tetris')).not.toBe(tetris)
  expect(passedOn).toBe(0)
})

test('arrows steer Snake and move the Sudoku cursor; Backspace erases', async () => {
  const { $, values } = await started()
  const keys = capture(registerKeys)
  const next = async () => ({}) as Record<string, never>
  const press = (pane: string, key: string) =>
    keys.get(`ui.key:${pane}:${key}`)?.($, { key, component: 'Pane', requestId: pane }, next)
  const read = (key: string) => (values.get(`play/${key}`)?.value as { value: Record<string, unknown> }).value

  // A new snake heads right; Up turns it.
  expect(read('snake').direction).toBe('right')
  expect(await press('play-snake', 'up')).toEqual({})
  await settle()
  const snake = read('snake')
  expect(snake.direction === 'up' || (snake.turns as string[]).includes('up')).toBe(true)

  // The cursor moves a row down and a column right, and comes back.
  const start = read('sudoku').selected as number
  const row = Math.floor(start / 9)
  const col = start % 9
  await press('play-sudoku', row < 8 ? 'down' : 'up')
  await settle()
  const moved = read('sudoku').selected as number
  expect(moved).toBe(start + (row < 8 ? 9 : -9))
  await press('play-sudoku', col < 8 ? 'right' : 'left')
  await settle()
  expect(read('sudoku').selected).toBe(moved + (col < 8 ? 1 : -1))

  // Backspace erases what the player wrote in an open cell.
  const sudoku = read('sudoku')
  const open = (sudoku.givens as number[]).indexOf(0)
  values.set('play/sudoku', {
    value: { shape: 'sudoku-1', value: { ...sudoku, selected: open, cells: (sudoku.cells as number[]).map((v, i) => (i === open ? 5 : v)) } },
    version: 99,
  })
  expect(await press('play-sudoku', 'backspace')).toEqual({})
  await settle()
  expect((read('sudoku').cells as number[])[open]).toBe(0)
})

test('arrows move the Tic-tac-toe cursor and Enter or Space places a mark', async () => {
  const { $, values } = await started()
  const keys = capture(registerKeys)
  let passedOn = 0
  const next = async () => {
    passedOn += 1
    return {}
  }
  const press = (key: string, extra: Record<string, unknown> = {}) =>
    keys.get(`ui.key:play-tictactoe:${key}`)?.($, { key, component: 'Pane', requestId: 'play-tictactoe', ...extra }, next)
  const read = () =>
    (values.get('play/tictactoe')?.value as { value: { cursor: number; cells: string[] } }).value

  expect(read().cursor).toBe(4)
  expect(await press('up')).toEqual({})
  await settle()
  expect(read().cursor).toBe(1)
  expect(await press('left')).toEqual({})
  await settle()
  expect(read().cursor).toBe(0)
  expect(await press('right')).toEqual({})
  expect(await press('down')).toEqual({})
  await settle()
  expect(read().cursor).toBe(4)

  expect(await press('return')).toEqual({})
  await settle()
  expect(read().cells[4]).toBe('X')
  expect(read().cells.filter(c => c === 'O')).toHaveLength(1)

  const free = read().cells.indexOf('')
  expect(await press('left')).toEqual({})
  await settle()
  const before = JSON.stringify(read())
  expect(await press('space', { ctrl: true })).toBeDefined()
  await settle()
  expect(passedOn).toBe(1)
  expect(JSON.stringify(read())).toBe(before)
  expect(await press('space')).toEqual({})
  await settle()
  expect(read().cells.filter(c => c === 'X')).toHaveLength(2)
  expect(free).toBeGreaterThanOrEqual(0)
})

test('arrows move the Tic-Tac-Go player and Backspace undoes the move', async () => {
  const { $, values } = await started()
  const keys = capture(registerKeys)
  let passedOn = 0
  const next = async () => {
    passedOn += 1
    return {}
  }
  const press = (key: string, extra: Record<string, unknown> = {}) =>
    keys.get(`ui.key:play-tictacgo:${key}`)?.($, { key, component: 'Pane', requestId: 'play-tictacgo', ...extra }, next)
  const read = () =>
    (values.get('play/tictacgo')?.value as { value: { player: number; moves: number; history: unknown[] } }).value

  const start = read()
  expect(start.moves).toBe(0)
  const first = solve(LEVELS[0]!)![0]!
  expect(await press(first)).toEqual({})
  await settle()
  expect(read().moves).toBe(1)
  expect(read().player).not.toBe(start.player)
  expect(await press('backspace')).toEqual({})
  await settle()
  expect(read().moves).toBe(0)
  expect(read().player).toBe(start.player)

  expect(await press(first, { ctrl: true })).toBeDefined()
  await settle()
  expect(passedOn).toBe(1)
  expect(read().moves).toBe(0)
})

test('Left and Right move the Bounce paddle; Space and Up launch the ball', async () => {
  const { $, values } = await started()
  const keys = capture(registerKeys)
  let passedOn = 0
  const next = async () => {
    passedOn += 1
    return {}
  }
  const press = (key: string, extra: Record<string, unknown> = {}) =>
    keys.get(`ui.key:play-bounce:${key}`)?.($, { key, component: 'Pane', requestId: 'play-bounce', ...extra }, next)
  const read = () =>
    (values.get('play/bounce')?.value as { value: { paddle: number; isServing: boolean; ball: { x: number } } }).value

  const start = read().paddle
  expect(await press('left')).toEqual({})
  await settle()
  expect(read().paddle).toBe(start - 2)
  expect(read().ball.x).toBe(start - 2 + 2)
  expect(await press('right')).toEqual({})
  expect(await press('right')).toEqual({})
  await settle()
  expect(read().paddle).toBe(start + 2)

  expect(read().isServing).toBe(true)
  expect(await press('space')).toEqual({})
  await settle()
  expect(read().isServing).toBe(false)
  expect(passedOn).toBe(0)

  const before = read().paddle
  expect(await press('right', { shift: true })).toBeDefined()
  await settle()
  expect(passedOn).toBe(1)
  expect(read().paddle).toBe(before)
})

test('Up launches the Bounce ball too', async () => {
  const { $, values } = await started()
  const keys = capture(registerKeys)
  const read = () => (values.get('play/bounce')?.value as { value: { isServing: boolean } }).value
  expect(read().isServing).toBe(true)
  const answer = await keys.get('ui.key:play-bounce:up')?.($, { key: 'up', component: 'Pane', requestId: 'play-bounce' }, async () => ({}))
  expect(answer).toEqual({})
  await settle()
  expect(read().isServing).toBe(false)
})

test('Up and Down move the Pong paddle; Space serves; a modifier passes the key on', async () => {
  const { $, values } = await started()
  const keys = capture(registerKeys)
  let passedOn = 0
  const next = async () => {
    passedOn += 1
    return {}
  }
  const press = (key: string, extra: Record<string, unknown> = {}) =>
    keys.get(`ui.key:play-pong:${key}`)?.($, { key, component: 'Pane', requestId: 'play-pong', ...extra }, next)
  const read = () =>
    (values.get('play/pong')?.value as { value: { player: number; isServing: boolean; ball: { y: number } } }).value

  const start = read().player
  expect(await press('up')).toEqual({})
  await settle()
  expect(read().player).toBe(start - 1)
  expect(read().ball.y).toBe(start - 1 + 2)
  expect(await press('down')).toEqual({})
  expect(await press('down')).toEqual({})
  await settle()
  expect(read().player).toBe(start + 1)

  expect(read().isServing).toBe(true)
  expect(await press('space')).toEqual({})
  await settle()
  expect(read().isServing).toBe(false)
  expect(passedOn).toBe(0)

  const before = read().player
  expect(await press('down', { shift: true })).toBeDefined()
  await settle()
  expect(passedOn).toBe(1)
  expect(read().player).toBe(before)
})

test('an arrow with a modifier held keeps its usual meaning', async () => {
  const { $, values } = await started()
  const keys = capture(registerKeys)
  let passedOn = 0
  const next = async () => {
    passedOn += 1
    return {}
  }
  const before = `${state(values, 'game2048')}|${state(values, 'tetris')}`
  for (const [pane, key] of [
    ['play-2048', 'left'],
    ['play-2048', 'up'],
    ['play-tetris', 'right'],
    ['play-tetris', 'space'],
  ] as const) {
    await keys.get(`ui.key:${pane}:${key}`)?.($, { key, shift: true, component: 'Pane', requestId: pane }, next)
  }
  await settle()
  expect(passedOn).toBe(4)
  expect(`${state(values, 'game2048')}|${state(values, 'tetris')}`).toBe(before)
})

test('a key is taken at once, before its move finishes', async () => {
  const { $ } = await started()
  // A state write that never finishes: the hook must still answer.
  const stuck = { ...$, state: { ...$.state, set: () => new Promise<never>(() => undefined) } }
  const keys = capture(registerKeys)
  for (const [pane, key] of [
    ['play-2048', 'left'],
    ['play-tetris', 'left'],
  ] as const) {
    const answer = await keys.get(`ui.key:${pane}:${key}`)?.(stuck, { key, component: 'Pane', requestId: pane }, async () => ({}))
    expect(answer).toEqual({})
  }
})
