import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'
import type { Engine, Mounted } from 'claude-code/testing'

import { loadLevel, newTicTacGo, step } from '../hooks/tictacgo/game'
import { LEVELS, parseLevel } from '../hooks/tictacgo/levels'
import {
  BOARD_COLOR, EYE_COLOR, LOSE_BG, PLAYER_BG, PLAYER_COLOR, WALL_BG, WIN_BG, X_COLOR, O_COLOR,
} from '../hooks/tictacgo/look'
import { solve } from '../hooks/tictacgo/solver'

// Drawing a pane through the engine is slow on a busy machine; the kit's
// default 5 s limit then fails tests that pass on their own.
const PANE_TIMEOUT = { timeoutMs: 15_000 }

const pane = (bodyColumns: number, bodyRows = 30) => ({
  plugin: 'play', component: 'Pane', requestId: 'play-tictacgo',
  props: { title: 'Tic-Tac-Go', isFocused: true, bodyColumns, placement: 'dock',
    scroll: { offset: 0, bodyRows }, view: {} },
}) as const
const RUN = { command: 'tictacgo', args: '', origin: { kind: 'composer' },
  presentation: { isFullscreen: true, columns: 120 } } as const
type Ui = Mounted<'terminal', 'Pane'>
type Surface = 'terminal' | 'desktop'
const SURFACES = ['terminal', 'desktop'] as const
const SMALL = { columns: 40, rows: 20 } as const
const FIRST = LEVELS[0]!
const { width: W, height: H } = parseLevel(FIRST)

const cellBoxes = async (ui: Ui) =>
  (await ui.findAll({ type: 'Box' })).filter(box => /^cell-\d+$/.test(box.key ?? ''))
const letter = async (ui: Ui, i: number) => ((await ui.find({ key: `cell-${i}` }))?.text ?? '').trim()
const letters = async (ui: Ui) => Promise.all(Array.from({ length: W * H }, (_, i) => letter(ui, i)))
const bg = async (ui: Ui, i: number) => (await ui.find({ key: `cell-${i}` }))?.props.backgroundColor
const header = async (ui: Ui) => (await ui.find({ type: 'Text', text: /^Tic-Tac-Go/ }))?.text ?? ''
const status = async (ui: Ui) => (await ui.findAll({ type: 'Text' })).map(t => t.text)
  .find(t => /^(Line up|Solved in|Three Xs)/.test(t)) ?? ''
const headerFor = (index: number, moves = 0, best = '-', solved = 0) =>
  `Tic-Tac-Go   Level ${index + 1}/12: ${LEVELS[index]!.name}   Moves ${moves}   Par ${LEVELS[index]!.par}   Best ${best}   Solved ${solved}/12`

async function setup($: Engine, on: On, isPlaced = true, stored?: string) {
  mock.clock(on, { now: 5_000 })
  const aliases: (readonly string[] | undefined)[] = []
  on('command.register', (_, e) => {
    if (e.name === 'tictacgo') aliases.push(e.aliases)
    return { value: { command: e.name } }
  })
  on('ui.open', () => ({ value: isPlaced
    ? { isPlaced: true as const } : { isPlaced: false as const, reason: 'no-surface' } }))
  // A store in memory that keeps every write, so a test can read what was saved.
  const saved = new Map<string, unknown>(stored === undefined ? [] : [['progressTicTacGo', stored]])
  on('store.get', (_, e) => ({ value: saved.get(e.key) }))
  on('store.set', (_, e) => {
    saved.set(e.key, e.value)
    return { value: undefined }
  })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const result = await $.command.run(RUN)
  return { aliases, result, saved, mount: async (surface: Surface, columns = 60, rows = 30) =>
    (await $.ui.mount({ ...pane(columns, rows), surface })) as unknown as Ui }
}

test('opens on both surfaces with one box per cell and the header', PANE_TIMEOUT, async ($, on) => {
  const { result, mount, aliases } = await setup($, on)
  expect(result.text).toContain('Tic-Tac-Go is open')
  expect(aliases).toEqual([['ttg']])
  for (const surface of SURFACES) {
    const ui = await mount(surface)
    expect(await cellBoxes(ui)).toHaveLength(W * H)
    expect((await ui.findAll({ type: 'Button' })).filter(b => b.key?.startsWith('cell-'))).toHaveLength(0)
    expect(await header(ui)).toBe(headerFor(0))
    expect(await status(ui)).toBe('Line up three Os (you count as one); never three Xs. Arrows or w a s d move, u undo, r reset.')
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
      expect((columns - Number(board.props.width)) % 2).toBe(0)
      await ui.unmount()
    }
  }
})

test('every button has a unique hotkey and the moves, undo, reset and level buttons are there', PANE_TIMEOUT, async ($, on) => {
  const { mount } = await setup($, on)
  const ui = await mount('desktop')
  const buttons = await ui.findAll({ type: 'Button' })
  const hotkeys = buttons.map(b => b.props.hotkey)
  expect(new Set(hotkeys).size).toBe(hotkeys.length)
  const label = (key: string) => buttons.find(b => b.key === key)?.props.label
  expect([label('up'), label('left'), label('down'), label('right')]).toEqual(['↑ w', '← a', '↓ s', '→ d'])
  expect(label('undo')).toBe('Undo (u)')
  expect(label('reset')).toBe('Reset (r)')
  expect(label('prev')).toBe('[ Prev')
  expect(label('next')).toBe('Next ]')
  expect(buttons.find(b => b.key === 'prev')?.props.hotkey).toBe('[')
  expect(buttons.find(b => b.key === 'next')?.props.hotkey).toBe(']')
  expect(buttons.find(b => b.key === 'up')?.props.autoFocus).toBe(true)
  await ui.unmount()
})

test('small panes draw letters: @ for the player, X, O and filled walls', PANE_TIMEOUT, async ($, on) => {
  const { mount } = await setup($, on)
  const ui = await mount('desktop', SMALL.columns, SMALL.rows)
  const { cells, player } = parseLevel(FIRST)
  const drawn = await letters(ui)
  expect(drawn[player]).toBe('@')
  cells.forEach((cell, i) => {
    if (cell === 'X' || cell === 'O') expect(drawn[i]).toBe(cell)
  })
  await ui.press({ key: 'next' })
  const walled = LEVELS.findIndex(level => level.rows.join('').includes('#'))
  for (let i = 1; i <= walled; i += 1) {
    if (i > 1) await ui.press({ key: 'next' })
  }
  const wall = parseLevel(LEVELS[walled]!).cells.indexOf('W')
  expect(await bg(ui, wall)).toBe(WALL_BG)
  await ui.unmount()
})

test('a big pane draws block marks and an eyed player', PANE_TIMEOUT, async ($, on) => {
  const { mount } = await setup($, on)
  const ui = await mount('desktop', 120, 80)
  const texts = await ui.findAll({ type: 'Text' })
  expect(texts.some(t => t.props.color === PLAYER_COLOR && t.text.includes('█'))).toBe(true)
  // The player's cell is tinted, so it stands apart from the O tiles.
  expect(texts.some(t => t.props.backgroundColor === PLAYER_BG)).toBe(true)
  expect(texts.some(t => t.props.color === EYE_COLOR && t.text.includes('█'))).toBe(true)
  const colors = new Set(texts.map(t => t.props.color))
  expect(colors.has(X_COLOR) || colors.has(O_COLOR)).toBe(true)
  await ui.unmount()
})

test('move, undo, reset, next and previous buttons change the drawing', PANE_TIMEOUT, async ($, on) => {
  const { mount } = await setup($, on)
  for (const surface of SURFACES) {
    const ui = await mount(surface, SMALL.columns, SMALL.rows)
    await ui.press({ key: 'reset' })
    // Down is a plain step: the solution of level 1 is a single winning push.
    const first = 'down'
    const before = await letters(ui)
    await ui.press({ key: first })
    expect(await header(ui)).toBe(headerFor(0, 1))
    expect(await letters(ui)).not.toEqual(before)
    await ui.press({ key: 'undo' })
    expect(await letters(ui)).toEqual(before)
    expect(await header(ui)).toBe(headerFor(0, 0))
    await ui.press({ key: first })
    await ui.press({ key: 'reset' })
    expect(await letters(ui)).toEqual(before)
    await ui.press({ key: 'prev' })
    expect(await header(ui)).toBe(headerFor(0))
    await ui.press({ key: 'next' })
    expect(await header(ui)).toBe(headerFor(1))
    await ui.press({ key: 'prev' })
    expect(await header(ui)).toBe(headerFor(0))
    await ui.unmount()
  }
})

test('solving level 1 through the buttons shows the solved status and records progress', PANE_TIMEOUT, async ($, on) => {
  const { mount, saved } = await setup($, on)
  const ui = await mount('desktop', SMALL.columns, SMALL.rows)
  const moves = solve(FIRST)!
  for (const key of moves) await ui.press({ key })
  const count = `${moves.length} ${moves.length === 1 ? 'move' : 'moves'}`
  expect(await status(ui)).toBe(`Solved in ${count}! Press ] or Next for the next level.`)
  expect(await header(ui)).toBe(headerFor(0, moves.length, String(moves.length), 1))
  const litCount = (await Promise.all(Array.from({ length: W * H }, (_, i) => bg(ui, i))))
    .filter(color => color === WIN_BG).length
  expect(litCount).toBeGreaterThanOrEqual(3)
  const progress = JSON.parse(String(saved.get('progressTicTacGo'))) as { solved: boolean[]; best: (number | null)[] }
  expect(progress.solved[0]).toBe(true)
  expect(progress.best[0]).toBe(moves.length)
  // The board is frozen until undo.
  const frozen = await letters(ui)
  await ui.press({ key: 'up' })
  await ui.press({ key: 'left' })
  expect(await letters(ui)).toEqual(frozen)
  await ui.press({ key: 'undo' })
  expect(await status(ui)).toMatch(/^Line up/)
  await ui.press({ key: 'next' })
  expect(await header(ui)).toBe(headerFor(1, 0, '-', 1))
  await ui.unmount()
})

test('three Xs lined up shows the error status and highlights the line until undo', PANE_TIMEOUT, async ($, on) => {
  const { mount } = await setup($, on)
  const ui = await mount('terminal', SMALL.columns, SMALL.rows)
  const found = LEVELS.flatMap((_, index) =>
    (['up', 'down', 'left', 'right'] as const)
      .filter(dir => step(loadLevel(newTicTacGo(12), index), dir).status === 'lost')
      .map(dir => ({ index, dir })))[0]
  expect(found).toBeDefined()
  for (let i = 0; i < found!.index; i += 1) await ui.press({ key: 'next' })
  await ui.press({ key: found!.dir })
  expect(await status(ui)).toBe('Three Xs lined up. Press u to undo or r to reset.')
  const colors = await Promise.all(Array.from({ length: (await cellBoxes(ui)).length }, (_, i) => bg(ui, i)))
  expect(colors.filter(color => color === LOSE_BG).length).toBeGreaterThanOrEqual(3)
  await ui.press({ key: 'undo' })
  expect(await status(ui)).toMatch(/^Line up/)
  await ui.unmount()
})

test('stored progress is shown, and a broken store falls back to none', PANE_TIMEOUT, async ($, on) => {
  const solved = Array.from({ length: 12 }, (_, i) => i < 3)
  const best = Array.from({ length: 12 }, (_, i) => (i === 0 ? 9 : null))
  const stored = await setup($, on, true, JSON.stringify({ solved, best }))
  const ui = await stored.mount('desktop', SMALL.columns, SMALL.rows)
  expect(await header(ui)).toBe(headerFor(0, 0, '9', 3))
  await ui.unmount()
})

test('a broken stored value starts with nothing solved', PANE_TIMEOUT, async ($, on) => {
  const { mount } = await setup($, on, true, 'not json')
  const ui = await mount('desktop', SMALL.columns, SMALL.rows)
  expect(await header(ui)).toBe(headerFor(0))
  await ui.unmount()
})

test('Tic-Tac-Go reports a pane that cannot be placed', PANE_TIMEOUT, async ($, on) => {
  const { result } = await setup($, on, false)
  expect(result.text).toBe('The Tic-Tac-Go pane could not be placed on this surface.')
})
