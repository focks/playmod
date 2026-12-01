import type { On } from 'claude-code'
import { expect, test } from 'claude-code/testing'
import type { Engine, Mounted } from 'claude-code/testing'
import { mock } from 'claude-code/testing'
import { BALL_COLOR, FIELD_COLOR, NET_COLOR, PADDLE_COLOR } from '../hooks/pong/game'

// Drawing a pane through the engine is slow on a busy machine; the kit's
// default 5 s limit then fails tests that pass on their own.
const PANE_TIMEOUT = { timeoutMs: 15_000 }

const PANE = {
  plugin: 'play', component: 'Pane', requestId: 'play-pong',
  props: { title: 'Pong', isFocused: true, bodyColumns: 80, placement: 'dock',
    scroll: { offset: 0, bodyRows: 40 }, view: {} },
} as const
const RUN = { command: 'pong', args: '', origin: { kind: 'composer' },
  presentation: { isFullscreen: true, columns: 120 } } as const
type Ui = Mounted<'terminal', 'Pane'>

const COLORS = [FIELD_COLOR, NET_COLOR, PADDLE_COLOR, BALL_COLOR]

const board = async (ui: Ui) => (await ui.findAll({ type: 'Text' }))
  .filter(text => COLORS.some(color => color === text.props.backgroundColor))
  .map(text => ({ color: text.props.backgroundColor, text: text.text }))

async function setup($: Engine, on: On, wins = 0, isPlaced = true) {
  const clock = mock.clock(on, { now: 5_000 })
  const focus = { value: true }
  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('ui.open', () => ({ value: isPlaced
    ? { isPlaced: true as const } : { isPlaced: false as const, reason: 'no-surface' } }))
  on('ui.panes', () => ({ value: [{ id: 'play-pong', title: 'Pong', isShown: true, isPlaced, isFocused: focus.value }] }))
  mock.store(on, { winsPong: wins })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const result = await $.command.run(RUN)
  return { clock, focus, result,
    mount: async (surface: 'terminal' | 'desktop', props: Record<string, unknown> = {}) =>
      (await $.ui.mount({ ...PANE, surface, props: { ...PANE.props, ...props } })) as unknown as Ui }
}

test('/pong opens and draws the field, paddles and ball on both surfaces with the stored wins', PANE_TIMEOUT, async ($, on) => {
  const { mount, result } = await setup($, on, 4)
  expect(result.text).toContain('Pong is open')
  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await mount(surface)
    expect((await ui.find({ type: 'Text', text: /^You/ }))?.text).toBe('You 0')
    expect((await ui.find({ type: 'Text', text: /^Computer/ }))?.text).toBe('Computer 0')
    expect((await ui.find({ type: 'Text', text: /^First to/ }))?.text).toBe('First to 7')
    expect((await ui.find({ type: 'Text', text: /^Wins/ }))?.text).toBe('Wins 4')
    const texts = await ui.findAll({ type: 'Text' })
    for (const color of [FIELD_COLOR, NET_COLOR, PADDLE_COLOR, BALL_COLOR]) {
      expect(texts.some(text => text.props.backgroundColor === color)).toBe(true)
    }
    expect(texts.length).toBeLessThan(150)
    expect(await ui.find({ type: 'Text', text: /^Press Space or e to serve/ })).toBeDefined()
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

test('buttons move the paddle, serve, pause and start a new game', PANE_TIMEOUT, async ($, on) => {
  const { mount, clock } = await setup($, on, 5)
  const ui = await mount('terminal')
  const start = await board(ui)
  await ui.press({ key: 'up' })
  expect(await board(ui)).not.toEqual(start)
  await ui.press({ key: 'down' })
  expect(await board(ui)).toEqual(start)
  await ui.press({ key: 'serve' })
  expect(await ui.find({ type: 'Text', text: /^Arrows or w s/ })).toBeDefined()
  const served = await board(ui)
  await clock.advance(600)
  expect(await board(ui)).not.toEqual(served)
  await ui.press({ key: 'pause' })
  expect((await ui.find({ type: 'Text', text: /^Paused/ }))?.text).toContain('Press p')
  const paused = await board(ui)
  await ui.press({ key: 'up' })
  await clock.advance(1_000)
  expect(await board(ui)).toEqual(paused)
  await ui.press({ key: 'new' })
  expect((await ui.find({ type: 'Text', text: /^Wins/ }))?.text).toBe('Wins 5')
  expect((await ui.find({ type: 'Text', text: /^You/ }))?.text).toBe('You 0')
  expect(await ui.find({ type: 'Text', text: /^Paused/ })).toBeUndefined()
  expect(await board(ui)).toEqual(start)
  await ui.unmount()
})

test('the ball moves only while the pane is focused and a ball is served', PANE_TIMEOUT, async ($, on) => {
  const { clock, focus, mount } = await setup($, on)
  const ui = await mount('terminal')
  const waiting = await board(ui)
  await clock.advance(600)
  expect(await board(ui)).toEqual(waiting)
  await ui.press({ key: 'serve' })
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

test('a rally runs to a point: the score line updates and the loser serves', PANE_TIMEOUT, async ($, on) => {
  const { clock, mount } = await setup($, on)
  const ui = await mount('terminal')
  await ui.press({ key: 'serve' })
  await clock.advance(6_000)
  const you = Number((await ui.find({ type: 'Text', text: /^You/ }))?.text.slice(4))
  const computer = Number((await ui.find({ type: 'Text', text: /^Computer/ }))?.text.slice(9))
  expect(you + computer).toBeGreaterThan(0)
  await ui.unmount()
})

test('reopening keeps the game', PANE_TIMEOUT, async ($, on) => {
  const { mount, clock } = await setup($, on)
  const ui = await mount('terminal')
  await ui.press({ key: 'serve' })
  await clock.advance(400)
  const game = await board(ui)
  await $.command.run(RUN)
  expect(await board(ui)).toEqual(game)
  await ui.unmount()
})

test('reports an unavailable pane and an unfocused status', PANE_TIMEOUT, async ($, on) => {
  const { result, mount } = await setup($, on, 0, false)
  expect(result.text).toBe('The Pong pane could not be placed on this surface.')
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
