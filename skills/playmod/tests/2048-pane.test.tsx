import { expect, mock, test } from 'claude-code/testing'
import type { ModelCompleteResult } from 'claude-code'

import { register } from '../hooks/register'

const PANE = {
  plugin: 'playmod',
  component: 'Pane',
  requestId: 'playmod-2048',
  props: {
    title: '2048',
    isFocused: true,
    bodyColumns: 60,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 30 },
    view: {},
  },
} as const

const SURFACES = ['terminal', 'desktop'] as const
const USAGE = {
  input_tokens: 10,
  output_tokens: 10,
  cache_creation_input_tokens: 0,
  cache_read_input_tokens: 0,
}

// A hook beneath the plugin answers a call on `$` as `{ value }`.
const answer = (value: ModelCompleteResult) => ({ value })

// The first legal move the prompt lists, so the fake answer is always legal.
const firstLegal = (prompt: string): string =>
  /Legal moves: ([a-z]+)/.exec(prompt)?.[1] ?? 'left'

// What each of the 16 tiles shows, in board order; '' for an empty one.
const tiles = async (ui: { find: (q: { key: string }) => Promise<{ text: string } | undefined> }) =>
  Promise.all(
    Array.from({ length: 16 }, async (_, i) => ((await ui.find({ key: `tile-${i}` }))?.text ?? '').trim()),
  )

test('the best score is read from the store', async ($, on) => {
  on('command.register', () => ({ value: { command: '2048' } }))
  mock.store(on, { best2048: 4096 })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect((await ui.find({ type: 'Text', text: /^Best/ }))?.text).toBe('Best 4096')
  await ui.unmount()
})

test('a store that fails still starts a game', async ($, on) => {
  on('command.register', () => ({ value: { command: '2048' } }))
  on('store.get', () => {
    throw new Error('store down')
  })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect((await tiles(ui)).filter(text => text !== '')).toHaveLength(2)
  await ui.unmount()
})

test('a new game shows two tiles and a zero score, on each surface', async ($, on) => {
  on('command.register', () => ({ value: { command: '2048' } }))
  mock.store(on)
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  for (const surface of SURFACES) {
    const ui = await $.ui.mount({ ...PANE, surface })
    expect((await ui.find({ type: 'Text', text: /^Score/ }))?.text).toBe('Score 0')
    const cells = await tiles(ui)
    expect(cells).toHaveLength(16)
    expect(cells.filter(text => text !== '')).toHaveLength(2)
    expect(await ui.find({ key: 'hint' })).toBeDefined()
    // A 60 by 30 pane gives square tiles of 6 columns by 3 rows, filled with
    // the original game's colors, on the board's own color.
    const boxes = (await ui.findAll({ type: 'Box' })).filter(b => /^tile-/.test(b.key ?? ''))
    expect(boxes).toHaveLength(16)
    expect(boxes.every(b => b.props.width === 6 && b.props.height === 3)).toBe(true)
    expect(boxes.filter(b => b.props.backgroundColor === '#cdc1b4')).toHaveLength(14)
    expect((await ui.findAll({ type: 'Box' })).filter(b => b.props.backgroundColor === '#bbada0')).toHaveLength(1)
    // A number is drawn as three rows of digits in its tile's colors.
    const digits = (await ui.findAll({ type: 'Text' })).filter(t => /[┏┓┗┛┃━╻╹╺╸┣┫]/.test(t.text))
    expect(digits.length).toBe(6)
    expect(digits.every(t => t.props.color === '#776e65' && typeof t.props.backgroundColor === 'string')).toBe(true)
    await ui.unmount()
  }
})

test('the bulb asks Claude and shows its move', async ($, on) => {
  const prompts: string[] = []
  on('command.register', () => ({ value: { command: '2048' } }))
  mock.store(on)
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('model.complete', (_, e) => {
    prompts.push(e.prompt)
    return answer({
      isAnswered: true,
      text: JSON.stringify({ move: firstLegal(e.prompt), reason: 'keeps the corner' }),
      usage: USAGE,
    })
  })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  await ui.press({ key: 'hint' })

  expect(prompts).toHaveLength(1)
  expect(prompts[0]).toContain('Current 2048 board')
  const line = await ui.find({ type: 'Text', text: /suggests/ })
  expect(line?.text).toMatch(/^Claude suggests . (up|down|left|right): keeps the corner$/)
  await ui.unmount()
})

test('when Claude cannot answer, local search gives the hint', async ($, on) => {
  on('command.register', () => ({ value: { command: '2048' } }))
  mock.store(on)
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('model.complete', () => answer({ isAnswered: false, reason: 'aborted', usage: USAGE }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'hint' })

  const line = await ui.find({ type: 'Text', text: /suggests/ })
  expect(line?.text).toMatch(/^Local search suggests .* Claude could not answer \(aborted\)/)
  await ui.unmount()
})

test('a failed hint can be asked again on the same board', async ($, on) => {
  let calls = 0
  on('command.register', () => ({ value: { command: '2048' } }))
  mock.store(on)
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('model.complete', (_, e) => {
    calls += 1
    if (calls === 1) {
      throw new Error('blocked model')
    }
    return answer({
      isAnswered: true,
      text: JSON.stringify({ move: firstLegal(e.prompt), reason: 'second try' }),
      usage: USAGE,
    })
  })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  await ui.press({ key: 'hint' })
  expect(await ui.find({ type: 'Text', text: /^Hint failed/ })).toBeDefined()

  await ui.press({ key: 'hint' })
  expect(calls).toBe(2)
  expect((await ui.find({ type: 'Text', text: /suggests/ }))?.text).toContain('second try')
  await ui.unmount()
})

test('a move adds a tile and clears the hint; new game starts over', async ($, on) => {
  on('command.register', () => ({ value: { command: '2048' } }))
  mock.store(on)
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('model.complete', (_, e) =>
    answer({
      isAnswered: true,
      text: JSON.stringify({ move: firstLegal(e.prompt), reason: 'x' }),
      usage: USAGE,
    }),
  )
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  await ui.press({ key: 'hint' })
  expect(await ui.find({ type: 'Text', text: /suggests/ })).toBeDefined()

  // Two tiles on an empty board: at least one direction always moves them.
  const before = (await tiles(ui)).join('|')
  for (const dir of ['up', 'left', 'down', 'right']) {
    if ((await tiles(ui)).join('|') === before) {
      await ui.press({ key: `move-${dir}` })
    }
  }
  const after = await tiles(ui)
  expect(after.join('|')).not.toBe(before)
  expect(after.filter(text => text !== '').length).toBeGreaterThanOrEqual(2)
  expect(await ui.find({ type: 'Text', text: /suggests/ })).toBeUndefined()
  expect(await ui.find({ type: 'Text', text: /Press the bulb/ })).toBeDefined()

  await ui.press({ key: 'new' })
  expect((await ui.find({ type: 'Text', text: /^Score/ }))?.text).toBe('Score 0')
  expect((await tiles(ui)).filter(text => text !== '')).toHaveLength(2)
  await ui.unmount()
})

// The test kit raises no `ui.key`, so the mod's hooks are taken from
// `register` and called the way the engine calls them, on a `$` whose state
// and store are kept in memory.
type Hook = (
  $: unknown,
  e: Record<string, unknown>,
  next: (e: unknown) => Promise<Record<string, never>>,
) => Promise<unknown>

const hooksOf = (): Map<string, Hook> => {
  const hooks = new Map<string, Hook>()
  const on = (event: string, matcher: unknown, hook?: unknown) => {
    const m = (typeof matcher === 'object' && matcher !== null ? matcher : {}) as { key?: string; requestId?: string }
    hooks.set(m.key === undefined ? event : `${event}:${m.requestId}:${m.key}`, (hook ?? matcher) as Hook)
    return { catch: () => undefined }
  }
  register(on as unknown as Parameters<typeof register>[0], {} as Parameters<typeof register>[1])
  return hooks
}

const memoryEngine = () => {
  const values = new Map<string, { value: unknown; version: number }>()
  const name = (ref: { plugin: string; key: string }) => `${ref.plugin}/${ref.key}`
  return {
    values,
    $: {
      state: {
        get: async (ref: { plugin: string; key: string }) => values.get(name(ref)) ?? { value: undefined, version: 0 },
        set: async (ref: { plugin: string; key: string }, value: unknown) => {
          const version = (values.get(name(ref))?.version ?? 0) + 1
          values.set(name(ref), { value, version })
          return { isSet: true, version }
        },
      },
      store: { get: async () => undefined, set: async () => undefined },
      command: { register: async () => undefined },
      clock: { every: () => ({ cancel: () => undefined }), now: async () => 0 },
    },
  }
}

const boardOf = (values: Map<string, { value: unknown; version: number }>): string =>
  JSON.stringify(values.get('playmod/game2048')?.value)

test('arrow keys move the tiles, and a modifier leaves the key alone', async () => {
  const hooks = hooksOf()
  const keys = [...hooks.keys()].filter(k => k.startsWith('ui.key:')).sort()
  expect(keys).toEqual(expect.arrayContaining(['ui.key:playmod-2048:down', 'ui.key:playmod-2048:left', 'ui.key:playmod-2048:right', 'ui.key:playmod-2048:up']))

  const { $, values } = memoryEngine()
  await hooks.get('session.start')?.($, { cwd: '/' }, async () => ({}))
  const start = boardOf(values)
  expect(start).toContain('"cells"')

  let passedOn = 0
  const next = async () => {
    passedOn += 1
    return {}
  }
  for (const key of ['up', 'left', 'down', 'right']) {
    await hooks.get(`ui.key:playmod-2048:${key}`)?.($, { key, shift: true, component: 'Pane', requestId: 'playmod-2048' }, next)
  }
  expect(passedOn).toBe(4)
  expect(boardOf(values)).toBe(start)

  // Two tiles on a board: at least one of the four arrows always moves them.
  for (const key of ['up', 'left', 'down', 'right']) {
    if (boardOf(values) === start) {
      await hooks.get(`ui.key:playmod-2048:${key}`)?.($, { key, component: 'Pane', requestId: 'playmod-2048' }, next)
    }
  }
  expect(passedOn).toBe(4)
  expect(boardOf(values)).not.toBe(start)
})

test('a larger pane draws larger square tiles and larger digits', async ($, on) => {
  on('command.register', () => ({ value: { command: '2048' } }))
  mock.store(on)
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  for (const surface of SURFACES) {
    const ui = await $.ui.mount({
      ...PANE,
      surface,
      props: { ...PANE.props, bodyColumns: 120, scroll: { offset: 0, bodyRows: 60 } },
    })
    const boxes = (await ui.findAll({ type: 'Box' })).filter(b => /^tile-/.test(b.key ?? ''))
    expect(boxes).toHaveLength(16)
    expect(boxes.every(b => b.props.width === 22 && b.props.height === 11)).toBe(true)
    // Each of the two starting tiles is drawn five rows tall in block digits.
    const rows = (await ui.findAll({ type: 'Text' })).filter(t => t.text.includes('██'))
    expect(rows).toHaveLength(10)
    await ui.unmount()
  }
})
