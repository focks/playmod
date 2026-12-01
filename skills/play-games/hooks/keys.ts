import type { On } from 'claude-code'

import type { Direction, Tetris } from '../types'
import { DIRECTIONS } from './g2048/game'
import { move, PANE_2048 } from './g2048/pane'
import { cryptoRandom, hardDrop, moveLeft, moveRight, rotate, softDrop } from './tetris/game'
import type { Random } from './tetris/game'
import { act, PANE_TETRIS } from './tetris/pane'
import { launchBall, nudgePaddle, PANE_BOUNCE } from './bounce/pane'
import { nudgePlayer, PANE_PONG, servePong } from './pong/pane'
import { PANE_SNAKE, steerSnake } from './snake/pane'
import { enterNumber, moveCursor, PANE_SUDOKU } from './sudoku/pane'
import { moveMark, PANE_TICTACTOE, placeAtCursor } from './tictactoe/pane'
import { PANE_TICTACGO, stepPlayer, undoMove } from './tictacgo/pane'

// Sudoku and Tic-tac-toe move their cursor one step: [row, column].
const SUDOKU_STEPS: Record<Direction, readonly [number, number]> = {
  up: [-1, 0],
  down: [1, 0],
  left: [0, -1],
  right: [0, 1],
}

const TETRIS_KEYS: Record<string, (game: Tetris, random: Random) => Tetris> = {
  left: moveLeft,
  right: moveRight,
  up: rotate,
  down: softDrop,
  space: hardDrop,
}

/**
 * Arrow keys (and space in Tetris) play every game while its pane has the keyboard.
 * Taking them also stops Left from leaving the pane. With a modifier held, a
 * key keeps its usual meaning. Needs a Claude Code build with the `ui.key`
 * event (2.1.333 or newer).
 *
 * A key left unanswered for 50 ms goes on to the engine (Left opens the
 * session switcher), so each hook takes the key at once and the move runs
 * just after, unawaited.
 */
export function registerKeys(on: On): void {
  for (const dir of DIRECTIONS) {
    on('ui.key', { component: 'Pane', requestId: PANE_2048, key: dir }, async ($, e, next) => {
      if (e.ctrl || e.shift || e.meta) {
        return next(e)
      }
      void move($, dir satisfies Direction).catch(() => undefined)
      return {}
    })
  }

  for (const [key, change] of Object.entries(TETRIS_KEYS)) {
    on('ui.key', { component: 'Pane', requestId: PANE_TETRIS, key }, async ($, e, next) => {
      if (e.ctrl || e.shift || e.meta) {
        return next(e)
      }
      void act($, game => change(game, cryptoRandom)).catch(() => undefined)
      return {}
    })
  }

  for (const dir of DIRECTIONS) {
    on('ui.key', { component: 'Pane', requestId: PANE_SNAKE, key: dir }, async ($, e, next) => {
      if (e.ctrl || e.shift || e.meta) {
        return next(e)
      }
      void steerSnake($, dir).catch(() => undefined)
      return {}
    })
  }

  for (const dir of DIRECTIONS) {
    const [row, col] = SUDOKU_STEPS[dir]
    on('ui.key', { component: 'Pane', requestId: PANE_SUDOKU, key: dir }, async ($, e, next) => {
      if (e.ctrl || e.shift || e.meta) {
        return next(e)
      }
      void moveCursor($, row, col).catch(() => undefined)
      return {}
    })
  }

  // Backspace and Delete erase the selected Sudoku cell, as 0 does.
  for (const key of ['backspace', 'delete']) {
    on('ui.key', { component: 'Pane', requestId: PANE_SUDOKU, key }, async ($, e, next) => {
      if (e.ctrl || e.shift || e.meta) {
        return next(e)
      }
      void enterNumber($, 0).catch(() => undefined)
      return {}
    })
  }

  // Bounce: Left and Right move the paddle; Up and Space launch the ball.
  for (const [key, step] of [['left', -2], ['right', 2]] as const) {
    on('ui.key', { component: 'Pane', requestId: PANE_BOUNCE, key }, async ($, e, next) => {
      if (e.ctrl || e.shift || e.meta) {
        return next(e)
      }
      void nudgePaddle($, step).catch(() => undefined)
      return {}
    })
  }

  for (const key of ['up', 'space']) {
    on('ui.key', { component: 'Pane', requestId: PANE_BOUNCE, key }, async ($, e, next) => {
      if (e.ctrl || e.shift || e.meta) {
        return next(e)
      }
      void launchBall($).catch(() => undefined)
      return {}
    })
  }

  // Pong: Up and Down move the paddle; Space serves.
  for (const [key, step] of [['up', -1], ['down', 1]] as const) {
    on('ui.key', { component: 'Pane', requestId: PANE_PONG, key }, async ($, e, next) => {
      if (e.ctrl || e.shift || e.meta) {
        return next(e)
      }
      void nudgePlayer($, step).catch(() => undefined)
      return {}
    })
  }

  on('ui.key', { component: 'Pane', requestId: PANE_PONG, key: 'space' }, async ($, e, next) => {
    if (e.ctrl || e.shift || e.meta) {
      return next(e)
    }
    void servePong($).catch(() => undefined)
    return {}
  })

  // Tic-tac-toe: arrows move the cursor; Enter and Space place a mark.
  for (const dir of DIRECTIONS) {
    const [row, col] = SUDOKU_STEPS[dir]
    on('ui.key', { component: 'Pane', requestId: PANE_TICTACTOE, key: dir }, async ($, e, next) => {
      if (e.ctrl || e.shift || e.meta) {
        return next(e)
      }
      void moveMark($, row, col).catch(() => undefined)
      return {}
    })
  }

  for (const key of ['return', 'space']) {
    on('ui.key', { component: 'Pane', requestId: PANE_TICTACTOE, key }, async ($, e, next) => {
      if (e.ctrl || e.shift || e.meta) {
        return next(e)
      }
      void placeAtCursor($).catch(() => undefined)
      return {}
    })
  }

  // Tic-Tac-Go: arrows move and push; Backspace undoes.
  for (const dir of DIRECTIONS) {
    on('ui.key', { component: 'Pane', requestId: PANE_TICTACGO, key: dir }, async ($, e, next) => {
      if (e.ctrl || e.shift || e.meta) {
        return next(e)
      }
      void stepPlayer($, dir satisfies Direction).catch(() => undefined)
      return {}
    })
  }

  on('ui.key', { component: 'Pane', requestId: PANE_TICTACGO, key: 'backspace' }, async ($, e, next) => {
    if (e.ctrl || e.shift || e.meta) {
      return next(e)
    }
    void undoMove($).catch(() => undefined)
    return {}
  })
}
