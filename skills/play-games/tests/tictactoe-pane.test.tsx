import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'
import type { Engine, Mounted } from 'claude-code/testing'

import type { TicTacToe } from '../types'
import { computerMove, newTicTacToe } from '../hooks/tictactoe/game'
import { BOARD_COLOR, CURSOR_BG, LINE_BG, O_COLOR, X_COLOR } from '../hooks/tictactoe/look'

// Drawing a pane through the engine is slow on a busy machine; the kit's
// default 5 s limit then fails tests that pass on their own.
const PANE_TIMEOUT = { timeoutMs: 15_000 }

const pane = (bodyColumns: number, bodyRows = 30) => ({
  plugin: 'play', component: 'Pane', requestId: 'play-tictactoe',
  props: { title: 'Tic-tac-toe', isFocused: true, bodyColumns, placement: 'dock',
    scroll: { offset: 0, bodyRows }, view: {} },
}) as const
const RUN = { command: 'tictactoe', args: '', origin: { kind: 'composer' },
  presentation: { isFullscreen: true, columns: 120 } } as const
type Ui = Mounted<'terminal', 'Pane'>
type Surface = 'terminal' | 'desktop'
const SURFACES = ['terminal', 'desktop'] as const
const NONE = { wins: 0, losses: 0, draws: 0 }
// Cells draw plain letters when the pane is small, which keeps marks easy to read.
const SMALL = { columns: 40, rows: 20 } as const

const cellBoxes = async (ui: Ui) =>
  (await ui.findAll({ type: 'Box' })).filter(box => /^cell-\d$/.test(box.key ?? ''))
const letter = async (ui: Ui, i: number) => ((await ui.find({ key: `cell-${i}` }))?.text ?? '').trim()
const letters = async (ui: Ui) => Promise.all(Array.from({ length: 9 }, (_, i) => letter(ui, i)))
const count = async (ui: Ui, mark: string) => (await letters(ui)).filter(l => l === mark).length
const bg = async (ui: Ui, i: number) => (await ui.find({ key: `cell-${i}` }))?.props.backgroundColor
const cursor = async (ui: Ui) => {
  const boxes = await cellBoxes(ui)
  return Number(boxes.find(box => box.props.backgroundColor === CURSOR_BG)?.key?.slice(5))
}
const header = async (ui: Ui) => (await ui.find({ type: 'Text', text: /^Tic-tac-toe/ }))?.text ?? ''
const status = async (ui: Ui) => (await ui.findAll({ type: 'Text' })).map(t => t.text)
  .find(t => /^(Your move|The computer|You win|A draw|Computer)/.test(t)) ?? ''

async function setup($: Engine, on: On, isPlaced = true, stored?: string) {
  mock.clock(on, { now: 5_000 })
  const aliases: (readonly string[] | undefined)[] = []
  on('command.register', (_, e) => {
    if (e.name === 'tictactoe') aliases.push(e.aliases)
    return { value: { command: e.name } }
  })
  on('ui.open', () => ({ value: isPlaced
    ? { isPlaced: true as const } : { isPlaced: false as const, reason: 'no-surface' } }))
  mock.store(on, stored === undefined ? {} : { tallyTicTacToe: stored })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const result = await $.command.run(RUN)
  return { aliases, result, mount: async (surface: Surface, columns = 60, rows = 30) =>
    (await $.ui.mount({ ...pane(columns, rows), surface })) as unknown as Ui }
}

test('opens on both surfaces with nine cell boxes, no cell buttons, and the header', PANE_TIMEOUT, async ($, on) => {
  const { result, mount, aliases } = await setup($, on)
  expect(result.text).toContain('Tic-tac-toe is open')
  expect(aliases).toEqual([['ttt']])
  for (const surface of SURFACES) {
    const ui = await mount(surface)
    expect(await cellBoxes(ui)).toHaveLength(9)
    expect((await ui.findAll({ type: 'Button' })).filter(b => b.key?.startsWith('cell-'))).toHaveLength(0)
    expect(await header(ui)).toBe('Tic-tac-toe   You: X   Wins 0   Losses 0   Draws 0   Level: Hard')
    expect(await status(ui)).toBe('Your move: arrows or w a s d to choose, Enter or Space to place, or press 1 to 9.')
    expect(await letters(ui)).toEqual(Array(9).fill(''))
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
      expect(board.props.alignItems).toBe('center')
      expect(board.props.rowGap).toBe(1)
      expect((columns - Number(board.props.width)) % 2).toBe(0)
      await ui.unmount()
    }
  }
})

test('every pane button has a unique hotkey and the keypad and moves are all there', PANE_TIMEOUT, async ($, on) => {
  const { mount } = await setup($, on)
  const ui = await mount('desktop')
  const buttons = await ui.findAll({ type: 'Button' })
  const hotkeys = buttons.map(b => b.props.hotkey)
  expect(new Set(hotkeys).size).toBe(hotkeys.length)
  for (const key of ['place-1', 'place-9', 'up', 'left', 'down', 'right', 'place', 'level', 'swap', 'new']) {
    expect(buttons.some(b => b.key === key)).toBe(true)
  }
  expect(buttons.find(b => b.key === 'up')?.props.autoFocus).toBe(true)
  expect(buttons.find(b => b.key === 'place-5')?.props.hotkey).toBe('5')
  await ui.unmount()
})

test('pressing a keypad button places X and the computer replies with one O', PANE_TIMEOUT, async ($, on) => {
  const { mount } = await setup($, on)
  for (const surface of SURFACES) {
    const ui = await mount(surface, SMALL.columns, SMALL.rows)
    await ui.press({ key: 'new' })
    await ui.press({ key: 'place-1' })
    expect(await letter(ui, 0)).toBe('X')
    expect(await count(ui, 'X')).toBe(1)
    expect(await count(ui, 'O')).toBe(1)
    const occupied = (await letters(ui)).filter(l => l !== '')
    expect(occupied).toHaveLength(2)
    await ui.press({ key: 'place-1' })
    expect(await count(ui, 'X')).toBe(1)
    await ui.unmount()
  }
})

test('large block marks and colors are drawn in a big pane', PANE_TIMEOUT, async ($, on) => {
  const { mount } = await setup($, on)
  const ui = await mount('desktop', 88, 60)
  await ui.press({ key: 'new' })
  await ui.press({ key: 'place-1' })
  const texts = await ui.findAll({ type: 'Text' })
  expect(texts.some(t => t.props.color === X_COLOR && t.text.includes('█'))).toBe(true)
  expect(texts.some(t => t.props.color === O_COLOR && t.text.includes('█'))).toBe(true)
  await ui.unmount()
})

test('arrow buttons move the cursor and place puts a mark there', PANE_TIMEOUT, async ($, on) => {
  const { mount } = await setup($, on)
  for (const surface of SURFACES) {
    const ui = await mount(surface, SMALL.columns, SMALL.rows)
    await ui.press({ key: 'new' })
    const start = await cursor(ui)
    expect(start).toBe(4)
    await ui.press({ key: 'up' })
    expect(await cursor(ui)).toBe(1)
    await ui.press({ key: 'left' })
    expect(await cursor(ui)).toBe(0)
    await ui.press({ key: 'left' })
    expect(await cursor(ui)).toBe(0)
    await ui.press({ key: 'right' })
    await ui.press({ key: 'down' })
    expect(await cursor(ui)).toBe(4)
    await ui.press({ key: 'place' })
    expect(await letter(ui, 4)).toBe('X')
    expect(await count(ui, 'O')).toBe(1)
    await ui.unmount()
  }
})

test('level, swap and new buttons change the drawing', PANE_TIMEOUT, async ($, on) => {
  const { mount } = await setup($, on)
  const ui = await mount('desktop', SMALL.columns, SMALL.rows)
  await ui.press({ key: 'new' })
  await ui.press({ key: 'level' })
  expect(await header(ui)).toContain('Level: Easy')
  expect((await ui.find({ key: 'level' }))?.props.label).toBe('Level: Easy (l)')
  await ui.press({ key: 'level' })
  expect(await header(ui)).toContain('Level: Hard')
  await ui.press({ key: 'place-9' })
  expect(await count(ui, 'X')).toBe(1)
  await ui.press({ key: 'swap' })
  expect(await header(ui)).toContain('You: O')
  expect(await count(ui, 'X')).toBe(1)
  expect(await count(ui, 'O')).toBe(0)
  await ui.press({ key: 'place-1' })
  expect(await letter(ui, 0)).toBe('O')
  await ui.press({ key: 'new' })
  expect(await header(ui)).toContain('You: O')
  expect(await count(ui, 'O')).toBe(0)
  expect(await count(ui, 'X')).toBe(1)
  await ui.press({ key: 'swap' })
  expect(await header(ui)).toContain('You: X')
  expect(await letters(ui)).toEqual(Array(9).fill(''))
  await ui.unmount()
})

test('a computer win highlights the line, counts a loss and says so', PANE_TIMEOUT, async ($, on) => {
  const { mount } = await setup($, on)
  const ui = await mount('terminal', SMALL.columns, SMALL.rows)
  await ui.press({ key: 'new' })
  // X 1, O center, X 2, O blocks at 3, X 4 lets O finish the 3-5-7 diagonal.
  for (const key of ['place-1', 'place-2', 'place-4']) await ui.press({ key })
  expect(await header(ui)).toContain('Losses 1')
  expect(await status(ui)).toBe('The computer wins. Press n for a new game.')
  const lit = (await Promise.all([0, 1, 2, 3, 4, 5, 6, 7, 8].map(i => bg(ui, i)))).filter(c => c === LINE_BG)
  expect(lit).toHaveLength(3)
  await ui.press({ key: 'place-9' })
  expect(await count(ui, 'X')).toBe(3)
  await ui.press({ key: 'new' })
  expect(await header(ui)).toContain('Losses 1')
  expect(await status(ui)).toMatch(/^Your move/)
  await ui.unmount()
})

test('a draw is reported and counted', PANE_TIMEOUT, async ($, on) => {
  const { mount } = await setup($, on)
  const ui = await mount('desktop', SMALL.columns, SMALL.rows)
  await ui.press({ key: 'new' })
  // The person plays perfectly too, so the game can only end in a draw.
  for (let turn = 0; turn < 5 && !(await status(ui)).startsWith('A draw'); turn += 1) {
    const cells = (await letters(ui)).map(l => (l === 'X' || l === 'O' ? l : '')) as TicTacToe['cells']
    const mine = computerMove({ ...newTicTacToe(NONE, 'hard', 'O'), cells, turn: 'X' }, () => 0)
    await ui.press({ key: `place-${mine.cells.findIndex((c, i) => c !== cells[i]) + 1}` })
  }
  expect(await status(ui)).toBe('A draw. Press n for a new game.')
  expect(await header(ui)).toContain('Draws 1')
  await ui.unmount()
})

test('the stored tally is shown, and a finished game is saved', PANE_TIMEOUT, async ($, on) => {
  const { mount } = await setup($, on, true, JSON.stringify({ wins: 4, losses: 2, draws: 1 }))
  const ui = await mount('desktop', SMALL.columns, SMALL.rows)
  await ui.press({ key: 'new' })
  expect(await header(ui)).toContain('Wins 4   Losses 2   Draws 1')
  for (const key of ['place-1', 'place-2', 'place-4']) await ui.press({ key })
  expect(await header(ui)).toContain('Wins 4   Losses 3   Draws 1')
  await ui.unmount()
})

test('a broken stored tally falls back to zero', PANE_TIMEOUT, async ($, on) => {
  const { mount } = await setup($, on, true, 'not json')
  const ui = await mount('desktop', SMALL.columns, SMALL.rows)
  await ui.press({ key: 'new' })
  expect(await header(ui)).toContain('Wins 0   Losses 0   Draws 0')
  await ui.unmount()
})

test('Tic-tac-toe reports a pane that cannot be placed', PANE_TIMEOUT, async ($, on) => {
  const { result } = await setup($, on, false)
  expect(result.text).toBe('The Tic-tac-toe pane could not be placed on this surface.')
})
