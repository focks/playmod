import { expect, mock, test } from 'claude-code/testing'
import type { Engine, Mounted } from 'claude-code/testing'
import type { On } from 'claude-code'

import { register } from '../hooks/register'

const PANE = {
  plugin: 'playmod',
  component: 'Pane',
  requestId: 'playmod-tetris',
  props: {
    title: 'Tetris',
    isFocused: true,
    bodyColumns: 60,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 30 },
    view: {},
  },
} as const

const SURFACES = ['terminal', 'desktop'] as const
const EMPTY = '#2a2a2a'
const GHOST = '#4a4a4a'
const OPEN_PANE = { id: 'playmod-tetris', title: 'Tetris', isShown: true, isPlaced: true }

type Ui = Mounted<'terminal', 'Pane'>

const RUN = {
  command: 'tetris',
  args: '',
  origin: { kind: 'composer' },
  presentation: { isFullscreen: true, columns: 120 },
} as const

async function setup($: Engine, on: On) {
  on('command.register', () => ({ value: { command: 'tetris' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  mock.store(on)
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.command.run(RUN)
  return {
    mount: async (surface: (typeof SURFACES)[number], props: Record<string, unknown> = {}) =>
      (await $.ui.mount({ ...PANE, surface, props: { ...PANE.props, ...props } })) as unknown as Ui,
  }
}

const cellBoxes = async (ui: Ui, prefix = 'cell-') =>
  (await ui.findAll({ type: 'Box' })).filter(b => (b.key ?? '').startsWith(prefix))

// Board indices that are neither empty nor ghost: the falling piece and locked cells.
const solid = async (ui: Ui): Promise<number[]> =>
  (await cellBoxes(ui))
    .filter(b => b.props.backgroundColor !== EMPTY && b.props.backgroundColor !== GHOST)
    .map(b => Number((b.key ?? '').slice('cell-'.length)))

const text = async (ui: Ui, pattern: RegExp) => (await ui.find({ type: 'Text', text: pattern }))?.text

test('the /tetris command opens the pane and starts a game', async ($, on) => {
  const { mount } = await setup($, on)
  const ui = await mount('terminal')
  expect((await solid(ui)).length).toBe(4)
  const result = await $.command.run(RUN)
  expect(result.text).toContain('Tetris is open')
  await ui.unmount()
})

test('the command reports a pane that could not be placed', async ($, on) => {
  on('command.register', () => ({ value: { command: 'tetris' } }))
  on('ui.open', () => ({ value: { isPlaced: false, reason: 'no-surface' } }))
  mock.store(on)
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const result = await $.command.run(RUN)
  expect(result.text).toBe('The Tetris pane could not be placed on this surface.')
})

test('the pane draws 200 square cells and the side panel, on each surface', async ($, on) => {
  const { mount } = await setup($, on)
  for (const surface of SURFACES) {
    const ui = await mount(surface)
    const board = await cellBoxes(ui)
    expect(board).toHaveLength(200)
    expect(board.every(b => b.props.width === 2 && b.props.height === 1)).toBe(true)
    const next = await cellBoxes(ui, 'next-')
    expect(next).toHaveLength(8)
    expect(next.filter(b => b.props.backgroundColor !== EMPTY)).toHaveLength(4)
    expect(await text(ui, /^Score 0$/)).toBeDefined()
    expect(await text(ui, /^Lines 0$/)).toBeDefined()
    expect(await text(ui, /^Level 1$/)).toBeDefined()
    expect(await text(ui, /^Best 0$/)).toBeDefined()
    expect(await text(ui, /^Next$/)).toBeDefined()
    await ui.unmount()
  }
})

test('a larger pane draws larger cells', async ($, on) => {
  const { mount } = await setup($, on)
  const ui = await mount('terminal', { bodyColumns: 120, scroll: { offset: 0, bodyRows: 60 } })
  const sizes = [...(await cellBoxes(ui)), ...(await cellBoxes(ui, 'next-'))]
  expect(sizes.every(b => b.props.width === 4 && b.props.height === 2)).toBe(true)
  await ui.unmount()
})

test('the best score is read from the store', async ($, on) => {
  on('command.register', () => ({ value: { command: 'tetris' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  mock.store(on, { bestTetris: 1200 })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.command.run(RUN)
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await text(ui, /^Best/)).toBe('Best 1200')
  await ui.unmount()
})

test('left and right move the piece a column; rotate turns it', async ($, on) => {
    const { mount } = await setup($, on)
  const ui = await mount('terminal')
  const start = await solid(ui)
  await ui.press({ key: 'left' })
  expect(await solid(ui)).toEqual(start.map(i => i - 1))
  await ui.press({ key: 'right' })
  await ui.press({ key: 'right' })
  expect(await solid(ui)).toEqual(start.map(i => i + 1))

  // Every kind but O changes shape when turned; a bag deals at most one O in a row.
  let isTurned = false
  for (let attempt = 0; attempt < 3 && !isTurned; attempt += 1) {
    const before = await solid(ui)
    await ui.press({ key: 'rotate' })
    const after = await solid(ui)
    expect(after).toHaveLength(before.length)
    isTurned = after.join() !== before.join()
    await ui.press({ key: 'drop' })
  }
  expect(isTurned).toBe(true)
  await ui.unmount()
})

test('a hard drop scores and locks the piece at the bottom', async ($, on) => {
    const { mount } = await setup($, on)
  const ui = await mount('desktop')
  await ui.press({ key: 'drop' })
  expect(await text(ui, /^Score/)).toBe('Score 36')
  const bottom = (await solid(ui)).filter(i => i >= 180)
  expect(bottom.length).toBeGreaterThanOrEqual(2)
  await ui.unmount()
})

test('pause freezes the label and status; new game starts over', async ($, on) => {
    const { mount } = await setup($, on)
  const ui = await mount('terminal')
  await ui.press({ key: 'drop' })
  await ui.press({ key: 'pause' })
  expect(await text(ui, /^Paused/)).toBe('Paused. Press p to resume.')
  expect((await ui.find({ key: 'pause' }))?.text).toContain('Resume (p)')
  const frozen = await solid(ui)
  await ui.press({ key: 'left' })
  expect(await solid(ui)).toEqual(frozen)

  await ui.press({ key: 'pause' })
  expect((await ui.find({ key: 'pause' }))?.text).toContain('Pause (p)')
  await ui.press({ key: 'new' })
  expect(await text(ui, /^Score/)).toBe('Score 0')
  expect((await solid(ui)).length).toBe(4)
  await ui.unmount()
})

test('the status line follows focus and the game ending', async ($, on) => {
    const { mount } = await setup($, on)
  const away = await mount('terminal', { isFocused: false })
  expect(await text(away, /^Focus this pane/)).toBeDefined()
  await away.unmount()

  const ui = await mount('terminal')
  expect(await text(ui, /^Arrows or a d w s/)).toBeDefined()
  for (let i = 0; i < 40 && (await text(ui, /^Game over/)) === undefined; i += 1) {
    await ui.press({ key: 'drop' })
  }
  expect(await text(ui, /^Game over/)).toBe('Game over. Press n for a new game.')
  await ui.press({ key: 'new' })
  expect(await text(ui, /^Game over/)).toBeUndefined()
  await ui.unmount()
})

test('gravity moves a focused pane\'s piece down and waits while it is away', async ($, on) => {
  const clock = mock.clock(on, { now: 5_000 })
  let isFocused = false
  on('ui.panes', () => ({ value: [{ ...OPEN_PANE, isFocused }] }))
  const { mount } = await setup($, on)
  const ui = await mount('terminal')
  const start = await solid(ui)

  await clock.advance(3_000)
  expect(await solid(ui)).toEqual(start)

  isFocused = true
  await clock.advance(1_200)
  const fallen = await solid(ui)
  expect(fallen.length).toBe(4)
  expect(fallen.every((index, i) => index > (start[i] ?? 0))).toBe(true)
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
    const m = (typeof matcher === 'object' && matcher !== null ? matcher : {}) as Record<string, string>
    hooks.set(`${event}:${m.requestId ?? m.command ?? ''}:${m.key ?? ''}`, (hook ?? matcher) as Hook)
    return { catch: () => undefined }
  }
  register(on as unknown as Parameters<typeof register>[0], {} as Parameters<typeof register>[1])
  return hooks
}

type Ref = { plugin: string; key: string }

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

type Saved = { piece: { rotation: number; row: number; col: number }; score: number }
const saved = (values: Map<string, { value: unknown; version: number }>): Saved =>
  (values.get('playmod/tetris')?.value as { value: Saved }).value

test('arrow keys and space play, and a modifier leaves the key alone', async () => {
  const hooks = hooksOf()
  const { $, values } = memoryEngine()
  const next = async () => ({}) as Record<string, never>
  await hooks.get('session.start::')?.($, { cwd: '/' }, next)
  await hooks.get('command.run:tetris:')?.($, { command: 'tetris' }, next)
  const press = (key: string, extra: Record<string, unknown> = {}) =>
    hooks.get(`ui.key:playmod-tetris:${key}`)?.($, { key, component: 'Pane', requestId: 'playmod-tetris', ...extra }, next)

  const start = saved(values)
  await press('left')
  expect(saved(values).piece.col).toBe(start.piece.col - 1)
  await press('right')
  await press('right')
  expect(saved(values).piece.col).toBe(start.piece.col + 1)
  await press('up')
  expect(saved(values).piece.rotation).toBe(1)
  await press('down')
  expect(saved(values).score).toBe(1)
  expect(saved(values).piece.row).toBe(start.piece.row + 1)
  await press('space')
  expect(saved(values).score).toBeGreaterThan(30)

  let passedOn = 0
  const counted = async () => {
    passedOn += 1
    return {} as Record<string, never>
  }
  const before = JSON.stringify(saved(values))
  for (const key of ['left', 'right', 'up', 'down', 'space']) {
    await hooks.get(`ui.key:playmod-tetris:${key}`)?.($, { key, ctrl: true, component: 'Pane', requestId: 'playmod-tetris' }, counted)
  }
  expect(passedOn).toBe(5)
  expect(JSON.stringify(saved(values))).toBe(before)
})
