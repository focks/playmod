import type { Register } from 'claude-code'

import { open2048, register2048, start2048 } from './g2048/pane'
import { registerKeys } from './keys'
import { openTetris, registerTetris, startTetris } from './tetris/pane'
import { openSnake, registerSnake, startSnake } from './snake/pane'
import { openBounce, registerBounce, startBounce } from './bounce/pane'
import { openPong, registerPong, startPong } from './pong/pane'
import { openSudoku, registerSudoku, startSudoku } from './sudoku/pane'
import { openTicTacGo, registerTicTacGo, startTicTacGo } from './tictacgo/pane'
import { openTicTacToe, registerTicTacToe, startTicTacToe } from './tictactoe/pane'

const COMMAND = 'play'
const GAMES: readonly { name: string; about: string }[] = [
  { name: '2048', about: 'slide and merge tiles; the bulb asks Claude for the next move' },
  { name: 'tetris', about: 'stack falling pieces and clear lines; the game waits while you are away' },
  { name: 'snake', about: 'eat food and grow; steer around the walls and your tail' },
  { name: 'sudoku', about: 'solve a unique puzzle with pencil notes and local hints' },
  { name: 'bounce', about: 'bounce the ball off your paddle and break every brick' },
  { name: 'pong', about: 'rally against the computer; first to 7 wins' },
  { name: 'tictactoe', about: 'three in a row against the computer, easy or unbeatable' },
  { name: 'tictacgo', about: 'push X and O tiles until three Os line up, never three Xs' },
]

const listing = (lead: string): string =>
  [lead, ...GAMES.map(game => `  /play ${game.name}: ${game.about}`)].join('\n')

/**
 * play: small games in a pane beside the chat. `/play <game>` opens one,
 * and each game also has a command of its own (`/2048`, `/tetris`, `/snake`, `/sudoku`, `/bounce`, `/pong`, `/tictactoe`, `/tictacgo`).
 */
export const register: Register = on => {
  register2048(on)
  registerTetris(on)
  registerKeys(on)
  registerSnake(on)
  registerSudoku(on)
  registerBounce(on)
  registerPong(on)
  registerTicTacToe(on)
  registerTicTacGo(on)

  on('session.start', async ($, e, next) => {
    await start2048($)
    await startTetris($)
    await startSnake($)
    await startSudoku($)
    await startBounce($)
    await startPong($)
    await startTicTacToe($)
    await startTicTacGo($)
    // Registered last and guarded: a command or skill that already holds the
    // name refuses it, and the individual game commands must still be there.
    try {
      await $.command.register({
        name: COMMAND,
        description: 'Play a game in a pane beside the chat: 2048, Tetris, Snake, Sudoku, Bounce, Pong, tic-tac-toe or Tic-Tac-Go',
        argumentHint: GAMES.map(game => game.name).join(' | '),
      })
    } catch {
      // /play stays with whoever holds it; the game commands still work.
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
    if (game === 'snake') {
      return openSnake($)
    }
    if (game === 'sudoku') {
      return openSudoku($)
    }
    if (game === 'bounce') {
      return openBounce($)
    }
    if (game === 'pong') {
      return openPong($)
    }
    if (game === 'tictactoe' || game === 'ttt' || game === 'tic-tac-toe') {
      return openTicTacToe($)
    }
    if (game === 'tictacgo' || game === 'ttg' || game === 'tic-tac-go') {
      return openTicTacGo($)
    }
    return { text: listing(game === '' ? 'play games:' : `No game called "${game}". play games:`) }
  }).catch(() => ({ text: listing('play could not open that game. Try again:') }))
}
