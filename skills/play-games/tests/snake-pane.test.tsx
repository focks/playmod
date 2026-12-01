import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'
import type { Engine, Mounted } from 'claude-code/testing'
import { COLORS } from '../hooks/snake/game'

// Drawing a pane through the engine is slow on a busy machine; the kit's
// default 5 s limit then fails tests that pass on their own.
const PANE_TIMEOUT = { timeoutMs: 15_000 }

const PANE = {
  plugin: 'play', component: 'Pane', requestId: 'play-snake',
  props: { title: 'Snake', isFocused: true, bodyColumns: 60, placement: 'dock',
    scroll: { offset: 0, bodyRows: 30 }, view: {} },
} as const
const RUN = { command: 'snake', args: '', origin: { kind: 'composer' },
  presentation: { isFullscreen: true, columns: 120 } } as const
type Ui = Mounted<'terminal', 'Pane'>

const board = async (ui: Ui) => (await ui.findAll({ type: 'Text' }))
  .filter(text => COLORS.some(color => color === text.props.backgroundColor))
  .map(text => ({ color: text.props.backgroundColor, text: text.text }))

async function setup($: Engine, on: On, best = 0, isPlaced = true) {
  const clock = mock.clock(on, { now: 5_000 })
  const focus = { value: true }
  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('ui.open', () => ({ value: isPlaced
    ? { isPlaced: true as const } : { isPlaced: false as const, reason: 'no-surface' } }))
  on('ui.panes', () => ({ value: [{ id: 'play-snake', title: 'Snake', isShown: true, isPlaced, isFocused: focus.value }] }))
  mock.store(on, { bestSnake: best })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const result = await $.command.run(RUN)
  return { clock, focus, result,
    mount: async (surface: 'terminal' | 'desktop', props: Record<string, unknown> = {}) =>
      (await $.ui.mount({ ...PANE, surface, props: { ...PANE.props, ...props } })) as unknown as Ui }
}

test('Snake opens on both surfaces with compact board rendering and a stored best', PANE_TIMEOUT, async ($, on) => {
  const { mount, result } = await setup($, on, 120)
  expect(result.text).toContain('Snake is open')
  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await mount(surface)
    expect((await ui.find({ type: 'Text', text: /^Best/ }))?.text).toBe('Best 120')
    const texts = await ui.findAll({ type: 'Text' })
    expect(texts.some(text => text.props.backgroundColor === COLORS[2])).toBe(true)
    expect(texts.some(text => text.props.backgroundColor === COLORS[3])).toBe(true)
    expect(texts.length).toBeLessThan(100)
    await ui.unmount()
  }
})

test('Snake controls steer, pause blocks movement, and new game preserves the best', PANE_TIMEOUT, async ($, on) => {
  const { mount, clock } = await setup($, on, 50)
  const ui = await mount('terminal')
  const initial = await board(ui)
  await ui.press({ key: 'move-up' })
  await ui.press({ key: 'move-left' })
  await clock.advance(600)
  expect(await board(ui)).not.toEqual(initial)
  await ui.press({ key: 'pause' })
  expect((await ui.find({ type: 'Text', text: /^Paused/ }))?.text).toContain('Press p')
  const paused = await board(ui)
  await ui.press({ key: 'move-down' })
  await clock.advance(1_000)
  expect(await board(ui)).toEqual(paused)
  await ui.press({ key: 'new' })
  expect((await ui.find({ type: 'Text', text: /^Best/ }))?.text).toBe('Best 50')
  expect((await ui.find({ type: 'Text', text: /^Score/ }))?.text).toBe('Score 0')
  expect(await ui.find({ type: 'Text', text: /^Paused/ })).toBeUndefined()
  await ui.unmount()
})

test('Snake timer moves only while focused and gives a full interval after returning', PANE_TIMEOUT, async ($, on) => {
  const { clock, focus, mount } = await setup($, on)
  const ui = await mount('terminal')
  const start = await board(ui)
  focus.value = false
  await clock.advance(600)
  expect(await board(ui)).toEqual(start)
  focus.value = true
  await clock.advance(100)
  expect(await board(ui)).toEqual(start)
  await clock.advance(250)
  expect(await board(ui)).not.toEqual(start)
  focus.value = false
  const away = await board(ui)
  await clock.advance(600)
  expect(await board(ui)).toEqual(away)
  focus.value = true
  await clock.advance(100)
  expect(await board(ui)).toEqual(away)
  await ui.unmount()
})

test('Snake reopening keeps the game; hitting the wall shows game over', PANE_TIMEOUT, async ($, on) => {
  const { clock, mount } = await setup($, on)
  const ui = await mount('terminal')
  await clock.advance(400)
  const game = await board(ui)
  await $.command.run(RUN)
  expect(await board(ui)).toEqual(game)
  await clock.advance(4_000)
  expect(await ui.find({ type: 'Text', text: /^Game over/ })).toBeDefined()
  await ui.unmount()
})

test('Snake reports an unavailable pane and an unfocused status', PANE_TIMEOUT, async ($, on) => {
  const { result, mount } = await setup($, on, 0, false)
  expect(result.text).toBe('The Snake pane could not be placed on this surface.')
  const ui = await mount('terminal', { isFocused: false })
  expect(await ui.find({ type: 'Text', text: /^Focus this pane/ })).toBeDefined()
  await ui.unmount()
})

test('Snake timer stays dormant before opening and stops polling after the pane closes', PANE_TIMEOUT, async ($, on) => {
  const clock = mock.clock(on, { now: 5_000 })
  let queries = 0
  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('ui.panes', () => { queries += 1; return { value: [] } })
  mock.store(on)
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await clock.advance(1_000)
  expect(queries).toBe(0)
  await $.command.run(RUN)
  await clock.advance(1_000)
  expect(queries).toBe(1)
  await clock.advance(600)
  expect(queries).toBe(1)
  await $.command.run(RUN)
  await clock.advance(100)
  expect(queries).toBe(2)
})
