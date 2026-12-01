import type { On } from 'claude-code'
import { expect, test } from 'claude-code/testing'
import type { Engine, Mounted } from 'claude-code/testing'
import { mock } from 'claude-code/testing'
import { BALL_COLOR, EMPTY_COLOR, PADDLE_COLOR } from '../hooks/bounce/game'

// Drawing a pane through the engine is slow on a busy machine; the kit's
// default 5 s limit then fails tests that pass on their own.
const PANE_TIMEOUT = { timeoutMs: 15_000 }

const PANE = {
  plugin: 'play', component: 'Pane', requestId: 'play-bounce',
  props: { title: 'Bounce', isFocused: true, bodyColumns: 60, placement: 'dock',
    scroll: { offset: 0, bodyRows: 40 }, view: {} },
} as const
const RUN = { command: 'bounce', args: '', origin: { kind: 'composer' },
  presentation: { isFullscreen: true, columns: 120 } } as const
type Ui = Mounted<'terminal', 'Pane'>

const COLORS = ['#e74c3c', '#e67e22', '#f1c40f', '#2ecc71', '#3498db', EMPTY_COLOR, PADDLE_COLOR, BALL_COLOR]

const board = async (ui: Ui) => (await ui.findAll({ type: 'Text' }))
  .filter(text => COLORS.some(color => color === text.props.backgroundColor))
  .map(text => ({ color: text.props.backgroundColor, text: text.text }))

async function setup($: Engine, on: On, best = 0, isPlaced = true) {
  const clock = mock.clock(on, { now: 5_000 })
  const focus = { value: true }
  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('ui.open', () => ({ value: isPlaced
    ? { isPlaced: true as const } : { isPlaced: false as const, reason: 'no-surface' } }))
  on('ui.panes', () => ({ value: [{ id: 'play-bounce', title: 'Bounce', isShown: true, isPlaced, isFocused: focus.value }] }))
  mock.store(on, { bestBounce: best })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const result = await $.command.run(RUN)
  return { clock, focus, result,
    mount: async (surface: 'terminal' | 'desktop', props: Record<string, unknown> = {}) =>
      (await $.ui.mount({ ...PANE, surface, props: { ...PANE.props, ...props } })) as unknown as Ui }
}

test('/bounce opens and draws bricks, paddle and ball on both surfaces with the stored best', PANE_TIMEOUT, async ($, on) => {
  const { mount, result } = await setup($, on, 120)
  expect(result.text).toContain('Bounce is open')
  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await mount(surface)
    expect((await ui.find({ type: 'Text', text: /^Best/ }))?.text).toBe('Best 120')
    expect((await ui.find({ type: 'Text', text: /^Lives/ }))?.text).toBe('Lives 3')
    expect((await ui.find({ type: 'Text', text: /^Level/ }))?.text).toBe('Level 1')
    const texts = await ui.findAll({ type: 'Text' })
    for (const color of ['#e74c3c', '#3498db', PADDLE_COLOR, BALL_COLOR]) {
      expect(texts.some(text => text.props.backgroundColor === color)).toBe(true)
    }
    expect(texts.length).toBeLessThan(150)
    expect(await ui.find({ type: 'Text', text: /^Press Space or/ })).toBeDefined()
    await ui.unmount()
  }
})

test('the field sits centered with equal gaps at even and odd pane widths', PANE_TIMEOUT, async ($, on) => {
  const { mount } = await setup($, on)
  for (const surface of ['terminal', 'desktop'] as const) {
    for (const columns of [88, 89]) {
      const ui = await mount(surface, { bodyColumns: columns })
      const field = (await ui.findAll({ type: 'Box' })).find(
        b => b.props.alignSelf === 'center' && typeof b.props.width === 'number',
      )
      expect(field).toBeDefined()
      expect(field?.props.alignItems).toBe('center')
      expect((columns - Number(field?.props.width)) % 2).toBe(0)
      await ui.unmount()
    }
  }
})

test('buttons move the paddle, launch the ball, pause and start a new game', PANE_TIMEOUT, async ($, on) => {
  const { mount, clock } = await setup($, on, 50)
  const ui = await mount('terminal')
  const start = await board(ui)
  await ui.press({ key: 'left' })
  const left = await board(ui)
  expect(left).not.toEqual(start)
  await ui.press({ key: 'right' })
  expect(await board(ui)).toEqual(start)
  await ui.press({ key: 'launch' })
  expect(await ui.find({ type: 'Text', text: /^Arrows or a d/ })).toBeDefined()
  const launched = await board(ui)
  await clock.advance(600)
  expect(await board(ui)).not.toEqual(launched)
  await ui.press({ key: 'pause' })
  expect((await ui.find({ type: 'Text', text: /^Paused/ }))?.text).toContain('Press p')
  const paused = await board(ui)
  await ui.press({ key: 'left' })
  await clock.advance(1_000)
  expect(await board(ui)).toEqual(paused)
  await ui.press({ key: 'new' })
  expect((await ui.find({ type: 'Text', text: /^Best/ }))?.text).toBe('Best 50')
  expect((await ui.find({ type: 'Text', text: /^Score/ }))?.text).toBe('Score 0')
  expect(await ui.find({ type: 'Text', text: /^Paused/ })).toBeUndefined()
  expect(await board(ui)).toEqual(start)
  await ui.unmount()
})

test('the ball moves only while the pane is focused and a launched ball', PANE_TIMEOUT, async ($, on) => {
  const { clock, focus, mount } = await setup($, on)
  const ui = await mount('terminal')
  const serving = await board(ui)
  await clock.advance(600)
  expect(await board(ui)).toEqual(serving)
  await ui.press({ key: 'launch' })
  const start = await board(ui)
  focus.value = false
  await clock.advance(600)
  expect(await board(ui)).toEqual(start)
  focus.value = true
  await clock.advance(50)
  expect(await board(ui)).toEqual(start)
  await clock.advance(250)
  expect(await board(ui)).not.toEqual(start)
  focus.value = false
  const away = await board(ui)
  await clock.advance(600)
  expect(await board(ui)).toEqual(away)
  await ui.unmount()
})

test('reopening keeps the game', PANE_TIMEOUT, async ($, on) => {
  const { mount, clock } = await setup($, on)
  const ui = await mount('terminal')
  await ui.press({ key: 'launch' })
  await clock.advance(400)
  const game = await board(ui)
  await $.command.run(RUN)
  expect(await board(ui)).toEqual(game)
  await ui.unmount()
})

test('reports an unavailable pane and an unfocused status', PANE_TIMEOUT, async ($, on) => {
  const { result, mount } = await setup($, on, 0, false)
  expect(result.text).toBe('The Bounce pane could not be placed on this surface.')
  const ui = await mount('terminal', { isFocused: false })
  expect(await ui.find({ type: 'Text', text: /^Focus this pane/ })).toBeDefined()
  await ui.unmount()
})

test('the timer stays dormant before opening and stops polling after the pane closes', PANE_TIMEOUT, async ($, on) => {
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
})
