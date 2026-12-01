import { expect, mock, test } from 'claude-code/testing'
import type { Engine, Mounted } from 'claude-code/testing'
import type { On } from 'claude-code'

// Drawing a pane through the engine is slow on a busy machine; the kit's
// default 5 s limit then fails tests that pass on their own.
const PANE_TIMEOUT = { timeoutMs: 15_000 }


const PANE = {
  plugin: 'play',
  component: 'Pane',
  requestId: 'play-tetris',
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
const OPEN_PANE = { id: 'play-tetris', title: 'Tetris', isShown: true, isPlaced: true }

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

test('the /tetris command opens the pane and starts a game', PANE_TIMEOUT, async ($, on) => {
  const { mount } = await setup($, on)
  const ui = await mount('terminal')
  expect((await solid(ui)).length).toBe(4)
  const result = await $.command.run(RUN)
  expect(result.text).toContain('Tetris is open')
  await ui.unmount()
})

test('the command reports a pane that could not be placed', PANE_TIMEOUT, async ($, on) => {
  on('command.register', () => ({ value: { command: 'tetris' } }))
  on('ui.open', () => ({ value: { isPlaced: false, reason: 'no-surface' } }))
  mock.store(on)
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const result = await $.command.run(RUN)
  expect(result.text).toBe('The Tetris pane could not be placed on this surface.')
})

test('the pane draws 200 square cells and the side panel, on each surface', PANE_TIMEOUT, async ($, on) => {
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

test('a larger pane draws larger cells', PANE_TIMEOUT, async ($, on) => {
  const { mount } = await setup($, on)
  const ui = await mount('terminal', { bodyColumns: 120, scroll: { offset: 0, bodyRows: 60 } })
  const sizes = [...(await cellBoxes(ui)), ...(await cellBoxes(ui, 'next-'))]
  expect(sizes.every(b => b.props.width === 4 && b.props.height === 2)).toBe(true)
  await ui.unmount()
})

test('the best score is read from the store', PANE_TIMEOUT, async ($, on) => {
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

test('left and right move the piece a column; rotate turns it', PANE_TIMEOUT, async ($, on) => {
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

test('a hard drop scores and locks the piece at the bottom', PANE_TIMEOUT, async ($, on) => {
    const { mount } = await setup($, on)
  const ui = await mount('desktop')
  await ui.press({ key: 'drop' })
  expect(await text(ui, /^Score/)).toBe('Score 36')
  const bottom = (await solid(ui)).filter(i => i >= 180)
  expect(bottom.length).toBeGreaterThanOrEqual(2)
  await ui.unmount()
})

test('pause freezes the label and status; new game starts over', PANE_TIMEOUT, async ($, on) => {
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

test('the status line follows focus and the game ending', PANE_TIMEOUT, async ($, on) => {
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

test('gravity moves a focused pane\'s piece down and waits while it is away', PANE_TIMEOUT, async ($, on) => {
  const clock = mock.clock(on, { now: 5_000 })
  let isFocused = false
  on('ui.panes', () => ({ value: [{ ...OPEN_PANE, isFocused }] }))
  const { mount } = await setup($, on)
  const ui = await mount('terminal')
  const start = await solid(ui)

  await clock.advance(1_100)
  expect(await solid(ui)).toEqual(start)

  isFocused = true
  await clock.advance(1_200)
  const fallen = await solid(ui)
  expect(fallen.length).toBe(4)
  expect(fallen.every((index, i) => index > (start[i] ?? 0))).toBe(true)
  await ui.unmount()
})
