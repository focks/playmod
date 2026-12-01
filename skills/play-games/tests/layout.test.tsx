import { expect, mock, test } from 'claude-code/testing'

import { boardWidth, tileSize } from '../hooks/g2048/tile'
import { centeredWidth } from '../hooks/layout'
import { cellScale, panelWidth, rowWidth } from '../hooks/tetris/game'

// Drawing a pane through the engine is slow on a busy machine; the kit's
// default 5 s limit then fails tests that pass on their own.
const PANE_TIMEOUT = { timeoutMs: 15_000 }

const SURFACES = ['terminal', 'desktop'] as const

const pane = (requestId: string, title: string, bodyColumns: number) =>
  ({
    plugin: 'play',
    component: 'Pane',
    requestId,
    props: {
      title,
      isFocused: true,
      bodyColumns,
      placement: 'dock',
      scroll: { offset: 0, bodyRows: 60 },
      view: {},
    },
  }) as const

test('a centered block leaves equal gaps: one column wider when the spare is odd', () => {
  expect(centeredWidth(82, 88)).toBe(82)
  expect(centeredWidth(82, 89)).toBe(83)
  expect(centeredWidth(34, 34)).toBe(34)
  expect(centeredWidth(40, 30)).toBe(40)
})

test('the 2048 board width counts four tiles, the gaps and the frame', () => {
  expect(boardWidth({ width: 18, height: 9 })).toBe(4 * 18 + 5 * 2)
  for (const columns of [40, 61, 89, 120]) {
    expect(boardWidth(tileSize(columns, 60))).toBeLessThanOrEqual(columns)
  }
})

test('the Tetris board and panel never outgrow the pane, and the panel width is fixed', () => {
  expect(panelWidth(1)).toBe(12)
  expect(panelWidth(3)).toBe(24)
  for (const columns of [34, 57, 58, 85, 86, 120]) {
    const k = cellScale(columns, 200)
    expect(k === 1 || rowWidth(k) <= columns).toBe(true)
  }
  expect(cellScale(58, 200)).toBe(2)
  expect(cellScale(57, 200)).toBe(1)
})

test('both boards sit centered with equal gaps, at even and odd pane widths', PANE_TIMEOUT, async ($, on) => {
  on('command.register', (_, e) => ({ value: { command: e.name } }))
  mock.store(on)
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  for (const surface of SURFACES) {
    for (const columns of [88, 89]) {
      const g2048 = await $.ui.mount({ ...pane('play-2048', '2048', columns), surface })
      const board = (await g2048.findAll({ type: 'Box' })).find(b => b.props.backgroundColor === '#bbada0')
      expect(board?.props.alignSelf).toBe('center')
      expect((columns - Number(board?.props.width)) % 2).toBe(0)
      await g2048.unmount()

      const tetris = await $.ui.mount({ ...pane('play-tetris', 'Tetris', columns), surface })
      const row = (await tetris.findAll({ type: 'Box' })).find(
        b => b.props.alignSelf === 'center' && typeof b.props.width === 'number',
      )
      expect(row).toBeDefined()
      expect((columns - Number(row?.props.width)) % 2).toBe(0)
      await tetris.unmount()
    }
  }
})
