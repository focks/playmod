import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'
import type { Engine, Mounted } from 'claude-code/testing'

const PANE = {
  plugin: 'play', component: 'Pane', requestId: 'play-sudoku',
  props: { title: 'Sudoku', isFocused: true, bodyColumns: 60, placement: 'dock',
    scroll: { offset: 0, bodyRows: 30 }, view: {} },
} as const
const RUN = { command: 'sudoku', args: '', origin: { kind: 'composer' },
  presentation: { isFullscreen: true, columns: 120 } } as const
type Ui = Mounted<'terminal', 'Pane'>
const grid = async (ui: Ui) => (await ui.findAll({ type: 'Button' })).filter(button => button.key?.startsWith('cell-'))
const label = async (ui: Ui, cell: number) => (await ui.find({ key: `cell-${cell}` }))?.props.label
const selected = async (ui: Ui): Promise<number> =>
  Number((await grid(ui)).find(cell => cell.props.variant === 'primary')?.key?.slice(5))

async function setup($: Engine, on: On, isPlaced = true) {
  mock.clock(on, { now: 5_000 })
  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('ui.open', () => ({ value: isPlaced
    ? { isPlaced: true as const } : { isPlaced: false as const, reason: 'no-surface' } }))
  mock.store(on)
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const result = await $.command.run(RUN)
  return { result, mount: async (surface: 'terminal' | 'desktop') =>
    (await $.ui.mount({ ...PANE, surface })) as unknown as Ui }
}

test('Sudoku opens a grid of 81 selectable cells on both surfaces and retains its puzzle', async ($, on) => {
  const { result, mount } = await setup($, on)
  expect(result.text).toContain('Sudoku is open')
  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await mount(surface)
    const cells = await grid(ui)
    expect(cells).toHaveLength(81)
    expect(cells.filter(cell => cell.props.variant === 'primary')).toHaveLength(1)
    const start = cells.map(cell => cell.props.label)
    await $.command.run(RUN)
    expect((await grid(ui)).map(cell => cell.props.label)).toEqual(start)
    await ui.unmount()
  }
})

test('Sudoku selecting, entering, erasing and notes controls change the selected cell', async ($, on) => {
  const { mount } = await setup($, on)
  const ui = await mount('terminal')
  const cell = await selected(ui)
  await ui.press({ key: `cell-${cell}` })
  await ui.press({ key: 'digit-3' })
  expect(String(await label(ui, cell))).toContain('3')
  await ui.press({ key: 'erase' })
  await ui.press({ key: 'notes' })
  await ui.press({ key: 'digit-2' })
  expect(await label(ui, cell)).toBe('(·)')
  expect((await ui.find({ type: 'Text', text: /^Row/ }))?.text).toContain('Notes mode · Notes: 2')
  await ui.press({ key: 'erase' })
  expect(await label(ui, cell)).toBe('( )')
  await ui.press({ key: 'right' })
  expect(await selected(ui)).toBe(Math.min(cell - cell % 9 + 8, cell + 1))
  await ui.unmount()
})

test('Sudoku givens are immutable and hints are local and counted', async ($, on) => {
  const { mount } = await setup($, on)
  const ui = await mount('desktop')
  const given = (await grid(ui)).findIndex(cell => /^ [1-9] $/.test(String(cell.props.label)))
  const original = await label(ui, given)
  await ui.press({ key: `cell-${given}` })
  await ui.press({ key: 'erase' })
  expect(await label(ui, given)).toBe(original)
  await ui.press({ key: 'hint' })
  expect(String(await label(ui, await selected(ui)))).toMatch(/^\([1-9]\)$/)
  expect((await ui.find({ type: 'Text', text: /^Sudoku/ }))?.text).toContain('Hints 1')
  await ui.press({ key: 'new' })
  expect((await ui.find({ type: 'Text', text: /^Sudoku/ }))?.text).toContain('Hints 0')
  await ui.unmount()
})

test('Sudoku shows conflicts and completion through pane handlers', async ($, on) => {
  const { mount } = await setup($, on)
  const ui = await mount('terminal')
  const cells = await grid(ui)
  const empty = cells.findIndex((cell, i) => cell.props.label === '( )' &&
    cells.some((peer, j) => Math.floor(i / 9) === Math.floor(j / 9) && /^ [1-9] $/.test(String(peer.props.label))))
  const peer = cells.find((cell, i) => Math.floor(i / 9) === Math.floor(empty / 9) && /^ [1-9] $/.test(String(cell.props.label)))!
  await ui.press({ key: `cell-${empty}` })
  await ui.press({ key: `digit-${String(peer.props.label).trim()}` })
  expect(await ui.find({ type: 'Text', text: /conflicting cells/ })).toBeDefined()
  for (let i = 0; i < 81 && !(await ui.find({ type: 'Text', text: /^Puzzle complete!/ })); i += 1) {
    await ui.press({ key: 'hint' })
  }
  expect(await ui.find({ type: 'Text', text: /^Puzzle complete!/ })).toBeDefined()
  await ui.unmount()
})

test('Sudoku reports a pane that cannot be placed', async ($, on) => {
  const { result } = await setup($, on, false)
  expect(result.text).toBe('The Sudoku pane could not be placed on this surface.')
})
