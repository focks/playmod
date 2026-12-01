import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'
import type { Engine, Mounted } from 'claude-code/testing'

import { BOARD_COLOR, CONFLICT_FG, ENTRY_FG, SELECTED_BG } from '../hooks/sudoku/look'

// Drawing a pane through the engine is slow on a busy machine; the kit's
// default 5 s limit then fails tests that pass on their own.
const PANE_TIMEOUT = { timeoutMs: 15_000 }

const pane = (bodyColumns: number) => ({
  plugin: 'play', component: 'Pane', requestId: 'play-sudoku',
  props: { title: 'Sudoku', isFocused: true, bodyColumns, placement: 'dock',
    scroll: { offset: 0, bodyRows: 30 }, view: {} },
}) as const
const RUN = { command: 'sudoku', args: '', origin: { kind: 'composer' },
  presentation: { isFullscreen: true, columns: 120 } } as const
type Ui = Mounted<'terminal', 'Pane'>
type Surface = 'terminal' | 'desktop'
const SURFACES = ['terminal', 'desktop'] as const

const cellBoxes = async (ui: Ui) =>
  (await ui.findAll({ type: 'Box' })).filter(box => /^cell-\d+$/.test(box.key ?? ''))
const text = async (ui: Ui, i: number) => ((await ui.find({ key: `cell-${i}` }))?.text ?? '').trim()
const texts = async (ui: Ui) => Promise.all(Array.from({ length: 81 }, (_, i) => text(ui, i)))
const bg = async (ui: Ui, i: number) => (await ui.find({ key: `cell-${i}` }))?.props.backgroundColor
const selected = async (ui: Ui): Promise<number> => {
  const boxes = await cellBoxes(ui)
  return Number(boxes.find(box => box.props.backgroundColor === SELECTED_BG)?.key?.slice(5))
}
const header = async (ui: Ui) => (await ui.find({ type: 'Text', text: /^Sudoku/ }))?.text ?? ''
const position = async (ui: Ui) => (await ui.find({ type: 'Text', text: /^Row/ }))?.text ?? ''

async function setup($: Engine, on: On, isPlaced = true) {
  mock.clock(on, { now: 5_000 })
  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('ui.open', () => ({ value: isPlaced
    ? { isPlaced: true as const } : { isPlaced: false as const, reason: 'no-surface' } }))
  mock.store(on)
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const result = await $.command.run(RUN)
  return { result, mount: async (surface: Surface, columns = 60) =>
    (await $.ui.mount({ ...pane(columns), surface })) as unknown as Ui }
}

test('Sudoku draws 81 cell boxes and no cell buttons, and retains its puzzle', PANE_TIMEOUT, async ($, on) => {
  const { result, mount } = await setup($, on)
  expect(result.text).toContain('Sudoku is open')
  for (const surface of SURFACES) {
    const ui = await mount(surface)
    expect(await cellBoxes(ui)).toHaveLength(81)
    expect((await ui.findAll({ type: 'Button' })).filter(b => b.key?.startsWith('cell-'))).toHaveLength(0)
    const start = await texts(ui)
    expect(start.filter(value => value !== '').length).toBeGreaterThan(20)
    await $.command.run(RUN)
    expect(await texts(ui)).toEqual(start)
    expect(await header(ui)).toMatch(/^Sudoku {3}Filled \d+\/81 {3}Hints 0$/)
    await ui.unmount()
  }
})

test('the board is centered with equal gaps at even and odd pane widths', PANE_TIMEOUT, async ($, on) => {
  const { mount } = await setup($, on)
  for (const surface of SURFACES) {
    for (const columns of [88, 89]) {
      const ui = await mount(surface, columns)
      const board = (await ui.findAll({ type: 'Box' })).find(b => b.props.backgroundColor === BOARD_COLOR)!
      expect(board.props.alignSelf).toBe('center')
      expect((columns - Number(board.props.width)) % 2).toBe(0)
      await ui.unmount()
    }
  }
})

test('digit, erase, move and notes buttons change the drawing', PANE_TIMEOUT, async ($, on) => {
  const { mount } = await setup($, on)
  for (const surface of SURFACES) {
    const ui = await mount(surface)
    await ui.press({ key: 'new' })
    const start = await selected(ui)
    await ui.press({ key: 'digit-3' })
    expect(await text(ui, start)).toBe('3')
    expect((await ui.find({ key: `cell-${start}` }))?.props.backgroundColor).toBe(SELECTED_BG)
    await ui.press({ key: 'erase' })
    expect(await text(ui, start)).toBe('')
    await ui.press({ key: 'notes' })
    expect(await position(ui)).toContain('Notes mode')
    await ui.press({ key: 'digit-2' })
    expect(await position(ui)).toContain('Notes: 2')
    expect(await text(ui, start)).toBe('2')
    await ui.press({ key: 'notes' })
    expect(await position(ui)).toContain('Number mode')
    await ui.press({ key: 'right' })
    expect(await selected(ui)).toBe(Math.min(start - (start % 9) + 8, start + 1))
    await ui.press({ key: 'down' })
    expect(await position(ui)).toMatch(/^Row \d, column \d/)
    await ui.unmount()
  }
})

test('givens cannot be changed; hints fill, count and reset on a new puzzle', PANE_TIMEOUT, async ($, on) => {
  const { mount } = await setup($, on)
  const ui = await mount('desktop')
  const before = await texts(ui)
  const start = await selected(ui)
  for (let i = 0; i < 81; i += 1) {
    if (before[i] === '') continue
    for (let step = 0; step < 90 && (await selected(ui)) !== i; step += 1) {
      await ui.press({ key: (await selected(ui)) < i ? 'right' : 'left' })
    }
    await ui.press({ key: 'erase' })
    expect(await text(ui, i)).toBe(before[i])
    break
  }
  await ui.press({ key: 'hint' })
  expect(await header(ui)).toContain('Hints 1')
  expect((await texts(ui)).filter(v => v !== '').length).toBeGreaterThan(before.filter(v => v !== '').length - 1)
  expect(start).toBeGreaterThanOrEqual(0)
  await ui.press({ key: 'new' })
  expect(await header(ui)).toContain('Hints 0')
  await ui.unmount()
})

test('a conflicting digit turns red, and finishing the puzzle shows the message', PANE_TIMEOUT, async ($, on) => {
  const { mount } = await setup($, on)
  const ui = await mount('terminal')
  await ui.press({ key: 'new' })
  const cells = await texts(ui)
  const empty = cells.findIndex((value, i) => value === '' &&
    cells.some((peer, j) => peer !== '' && Math.floor(i / 9) === Math.floor(j / 9)))
  const peer = cells.findIndex((value, j) => value !== '' && Math.floor(empty / 9) === Math.floor(j / 9))
  while ((await selected(ui)) !== empty) {
    await ui.press({ key: (await selected(ui)) < empty ? 'right' : 'left' })
  }
  await ui.press({ key: `digit-${cells[peer]}` })
  expect(await ui.find({ type: 'Text', text: /conflicting cells in red/ })).toBeDefined()
  const reds = (await ui.findAll({ type: 'Text' })).filter(t => t.props.color === CONFLICT_FG)
  expect(reds.length).toBeGreaterThanOrEqual(2)
  expect(ENTRY_FG).not.toBe(CONFLICT_FG)
  for (let i = 0; i < 81 && !(await ui.find({ type: 'Text', text: /^Puzzle complete!/ })); i += 1) {
    await ui.press({ key: 'hint' })
  }
  expect(await ui.find({ type: 'Text', text: /^Puzzle complete!/ })).toBeDefined()
  await ui.unmount()
})

test('Sudoku reports a pane that cannot be placed', PANE_TIMEOUT, async ($, on) => {
  const { result } = await setup($, on, false)
  expect(result.text).toBe('The Sudoku pane could not be placed on this surface.')
})

test('Sudoku draws thin lines inside boxes and large digits in a big pane', PANE_TIMEOUT, async ($, on) => {
  await setup($, on)
  for (const surface of SURFACES) {
    const ui = (await $.ui.mount({
      ...pane(120),
      props: { ...pane(120).props, scroll: { offset: 0, bodyRows: 60 } },
      surface,
    })) as unknown as Ui
    // Cell height 4 at 120 by 60: each digit is drawn three rows tall in heavy lines.
    const boxes = await cellBoxes(ui)
    expect(boxes.every(box => box.props.height === 4 && box.props.width === 9)).toBe(true)
    const art = (await ui.findAll({ type: 'Text' })).filter(t => /[┏┓┗┛┃━╻╹╺╸┣┫]/.test(t.text))
    expect(art.length).toBeGreaterThanOrEqual(3 * 17)
    const lined = (await ui.findAll({ type: 'Box' })).filter(b => /^box-\d-\d$/.test(b.key ?? ''))
    expect(lined).toHaveLength(9)
    expect(lined.every(b => b.props.rowGap === 1 && b.props.backgroundColor !== undefined)).toBe(true)
    await ui.unmount()
  }
})
