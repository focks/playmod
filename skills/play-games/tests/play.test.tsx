import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'
import type { On } from 'claude-code'

// Drawing a pane through the engine is slow on a busy machine; the kit's
// default 5 s limit then fails tests that pass on their own.
const PANE_TIMEOUT = { timeoutMs: 15_000 }

const run = (args: string) =>
  ({
    command: 'play',
    args,
    origin: { kind: 'composer' },
    presentation: { isFullscreen: true, columns: 120 },
  }) as const

async function start($: Engine, on: On, refuse: readonly string[] = []) {
  const registered: string[] = []
  on('command.register', (_, e) => {
    if (refuse.includes(e.name)) {
      throw new Error(`"/${e.name}" refused: taken`)
    }
    registered.push(e.name)
    return { value: { command: e.name } }
  })
  on('ui.open', () => ({ value: { isPlaced: true } }))
  mock.store(on)
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  return registered
}

test('/play opens all eight games', PANE_TIMEOUT, async ($, on) => {
  const registered = await start($, on)
  expect([...registered].sort()).toEqual(['2048', 'bounce', 'play', 'pong', 'snake', 'sudoku', 'tetris', 'tictacgo', 'tictactoe'])

  expect((await $.command.run(run('2048'))).text).toContain('2048 is open')
  expect((await $.command.run(run('  Tetris '))).text).toContain('Tetris is open')
  expect((await $.command.run(run('snake'))).text).toContain('Snake is open')
  expect((await $.command.run(run('  SUDOKU '))).text).toContain('Sudoku is open')
  expect((await $.command.run(run(' Bounce '))).text).toContain('Bounce is open')
  expect((await $.command.run(run('pong'))).text).toContain('Pong is open')
  for (const name of ['tictactoe', ' TTT ', 'tic-tac-toe']) {
    expect((await $.command.run(run(name))).text).toContain('Tic-tac-toe is open')
  }
  for (const name of ['tictacgo', ' TTG ', 'tic-tac-go']) {
    expect((await $.command.run(run(name))).text).toContain('Tic-Tac-Go is open')
  }
})

test('/play alone, or with an unknown game, lists the games', PANE_TIMEOUT, async ($, on) => {
  await start($, on)
  const listing = (await $.command.run(run(''))).text
  expect(listing).toContain('/play 2048')
  expect(listing).toContain('/play tetris')
  expect(listing).toContain('/play snake')
  expect(listing).toContain('/play sudoku')
  expect(listing).toContain('/play bounce')
  expect(listing).toContain('/play pong')
  expect(listing).toContain('/play tictactoe')
  expect(listing).toContain('/play tictacgo')
  expect((await $.command.run(run('chess'))).text).toMatch(/^No game called "chess"/)
})

test('all game commands still register when /play is taken', PANE_TIMEOUT, async ($, on) => {
  const registered = await start($, on, ['play'])
  expect([...registered].sort()).toEqual(['2048', 'bounce', 'pong', 'snake', 'sudoku', 'tetris', 'tictacgo', 'tictactoe'])
})
