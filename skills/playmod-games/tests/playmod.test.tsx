import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'
import type { On } from 'claude-code'

const run = (args: string) =>
  ({
    command: 'playmod',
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

test('/playmod 2048 and /playmod tetris open the games', async ($, on) => {
  const registered = await start($, on)
  expect([...registered].sort()).toEqual(['2048', 'playmod', 'tetris'])

  expect((await $.command.run(run('2048'))).text).toContain('2048 is open')
  expect((await $.command.run(run('  Tetris '))).text).toContain('Tetris is open')
})

test('/playmod alone, or with an unknown game, lists the games', async ($, on) => {
  await start($, on)
  const listing = (await $.command.run(run(''))).text
  expect(listing).toContain('/playmod 2048')
  expect(listing).toContain('/playmod tetris')
  expect((await $.command.run(run('chess'))).text).toMatch(/^No game called "chess"/)
})

test('/2048 and /tetris still register when /playmod is taken', async ($, on) => {
  const registered = await start($, on, ['playmod'])
  expect([...registered].sort()).toEqual(['2048', 'tetris'])
})
