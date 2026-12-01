import type { Register } from 'claude-code'

import { register2048, start2048 } from './g2048/pane'
import { registerTetris, startTetris } from './tetris/pane'

/**
 * playmod: small games in a pane beside the chat, each with its own command.
 * `/playmod` itself is the plugin's skill (SKILL.md), so no command takes that name.
 */
export const register: Register = on => {
  register2048(on)
  registerTetris(on)

  on('session.start', async ($, e, next) => {
    await start2048($)
    await startTetris($)
    return next(e)
  })
}
