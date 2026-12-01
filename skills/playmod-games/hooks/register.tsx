import type { Register } from 'claude-code'

import { open2048, register2048, start2048 } from './g2048/pane'
import { registerKeys } from './keys'
import { openTetris, registerTetris, startTetris } from './tetris/pane'

const COMMAND = 'playmod'
const GAMES: readonly { name: string; about: string }[] = [
  { name: '2048', about: 'slide and merge tiles; the bulb asks Claude for the next move' },
  { name: 'tetris', about: 'stack falling pieces and clear lines; the game waits while you are away' },
]

const listing = (lead: string): string =>
  [lead, ...GAMES.map(game => `  /playmod ${game.name}: ${game.about}`)].join('\n')

/**
 * playmod: small games in a pane beside the chat. `/playmod <game>` opens one,
 * and each game also has a command of its own (`/2048`, `/tetris`).
 */
export const register: Register = on => {
  register2048(on)
  registerTetris(on)
  registerKeys(on)

  on('session.start', async ($, e, next) => {
    await start2048($)
    await startTetris($)
    // Registered last and guarded: a command or skill that already holds the
    // name refuses it, and /2048 and /tetris must still be there.
    try {
      await $.command.register({
        name: COMMAND,
        description: 'Play a game in a pane beside the chat: 2048 or Tetris',
        argumentHint: GAMES.map(game => game.name).join(' | '),
      })
    } catch {
      // /playmod stays with whoever holds it; the game commands still work.
    }
    return next(e)
  })

  on('command.run', { command: COMMAND }, async ($, e) => {
    const game = e.args.trim().toLowerCase()
    if (game === '2048') {
      return open2048($)
    }
    if (game === 'tetris') {
      return openTetris($)
    }
    return { text: listing(game === '' ? 'playmod games:' : `No game called "${game}". playmod games:`) }
  }).catch(() => ({ text: listing('playmod could not open that game. Try again:') }))
}
