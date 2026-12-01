import { expect, test } from 'claude-code/testing'

import { registerKeys } from '../hooks/keys'
import { register } from '../hooks/register'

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
  JSON.stringify(values.get(`playmod/${key}`)?.value)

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
  await game.get('command.run:tetris:')?.(engine.$, { command: 'tetris', args: '' }, next)
  return engine
}

test('the arrow keys and space each have a hook on their pane', () => {
  const keys = [...capture(registerKeys).keys()].sort()
  expect(keys).toEqual([
    'ui.key:playmod-2048:down',
    'ui.key:playmod-2048:left',
    'ui.key:playmod-2048:right',
    'ui.key:playmod-2048:up',
    'ui.key:playmod-tetris:down',
    'ui.key:playmod-tetris:left',
    'ui.key:playmod-tetris:right',
    'ui.key:playmod-tetris:space',
    'ui.key:playmod-tetris:up',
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
      expect(await press('playmod-2048', key)).toEqual({})
      await settle()
    }
  }
  expect(state(values, 'game2048')).not.toBe(board)

  const tetris = state(values, 'tetris')
  expect(await press('playmod-tetris', 'space')).toEqual({})
  await settle()
  expect(state(values, 'tetris')).not.toBe(tetris)
  expect(passedOn).toBe(0)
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
    ['playmod-2048', 'left'],
    ['playmod-2048', 'up'],
    ['playmod-tetris', 'right'],
    ['playmod-tetris', 'space'],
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
    ['playmod-2048', 'left'],
    ['playmod-tetris', 'left'],
  ] as const) {
    const answer = await keys.get(`ui.key:${pane}:${key}`)?.(stuck, { key, component: 'Pane', requestId: pane }, async () => ({}))
    expect(answer).toEqual({})
  }
})
