import { atom, read, update } from 'claude-code'
import type { EngineInterface, On } from 'claude-code'

import type { Tetris } from '../../types'
import {
  cellScale,
  COLUMNS,
  cryptoRandom,
  gravityMs,
  hardDrop,
  moveLeft,
  moveRight,
  newTetris,
  ROWS,
  rotate,
  softDrop,
  tick,
  togglePause,
} from './game'
import type { Random } from './game'
import { BOARD_COLOR, boardColors, PREVIEW_COLUMNS, previewColors } from './look'

export const PANE_TETRIS = 'playmod-tetris'
const PANE = PANE_TETRIS
const COMMAND = 'tetris'
const BEST_KEY = 'bestTetris'
const TICK_MS = 100

const EMPTY_GAME: Tetris = {
  cells: Array<number>(COLUMNS * ROWS).fill(0),
  piece: null,
  next: 'I',
  bag: [],
  score: 0,
  lines: 0,
  level: 1,
  best: 0,
  isOver: false,
  isPaused: false,
}

// Bump a tag when the type's fields change: a value stored under another tag
// is read as the initial value, and stored values outlive a reload.
const gameAtom = atom({ plugin: 'playmod', key: 'tetris' } as const, EMPTY_GAME, {
  shape: 'tetris-1',
})

// Time of the last gravity step. Timer bookkeeping, not game state: a reload
// only delays the next step by one period.
let lastFallAt = 0

const isFresh = (game: Tetris): boolean => game.piece === null && !game.isOver

// The best score is kept across sessions; a store that fails costs only that.
async function loadBest($: EngineInterface): Promise<number> {
  try {
    const stored = Number(await $.store.get(BEST_KEY))
    return Number.isFinite(stored) ? stored : 0
  } catch {
    return 0
  }
}

async function saveBest($: EngineInterface, game: Tetris): Promise<void> {
  try {
    if (game.best > (await loadBest($))) {
      await $.store.set(BEST_KEY, game.best)
    }
  } catch {
    // Not kept this time; the session's own state still holds it.
  }
}

async function startNewGame($: EngineInterface): Promise<void> {
  const best = await loadBest($)
  await update($, gameAtom, old => newTetris(Math.max(best, old.best), cryptoRandom))
}

// Runs one change on the game; a score that beats the best is stored.
async function act($: EngineInterface, change: (game: Tetris) => Tetris): Promise<void> {
  const before = await read($, gameAtom)
  const after = await update($, gameAtom, change)
  if (after.best > before.best) {
    await saveBest($, after)
  }
}

const moveKeys: Record<string, (game: Tetris, random: Random) => Tetris> = {
  left: moveLeft,
  right: moveRight,
  up: rotate,
  down: softDrop,
  space: hardDrop,
}

async function fall($: EngineInterface): Promise<void> {
  try {
    const game = await read($, gameAtom)
    if (game.piece === null || game.isOver || game.isPaused) {
      return
    }
    const panes = await $.ui.panes()
    if (!panes.some(p => p.id === PANE && p.isFocused)) {
      return
    }
    const now = await $.clock.now()
    // The first look, or a clock that went back, only sets the baseline.
    if (lastFallAt === 0 || now < lastFallAt) {
      lastFallAt = now
      return
    }
    if (now - lastFallAt >= gravityMs(game.level)) {
      lastFallAt = now
      await act($, g => tick(g, cryptoRandom))
    }
  } catch {
    // A failed timer callback must not stop the timer; the next period retries.
  }
}

function openPane($: EngineInterface) {
  return $.ui.open({ id: PANE, title: 'Tetris', focus: true })
}

const statusLine = (game: Tetris, isFocused: boolean) => {
  if (game.isOver) {
    return { text: 'Game over. Press n for a new game.', bold: true, color: 'error' } as const
  }
  if (game.isPaused) {
    return { text: 'Paused. Press p to resume.' } as const
  }
  if (!isFocused) {
    return { text: 'Focus this pane to play; the game waits meanwhile.', dimColor: true } as const
  }
  return { text: 'Arrows or a d w s move, space or x drops, p pauses.', dimColor: true } as const
}

/** Adds the /tetris command and starts the gravity timer; run at session start. */
export async function startTetris($: EngineInterface): Promise<void> {
  await $.command.register({ name: COMMAND, description: 'Play Tetris in a pane beside the chat' })
  $.clock.every(TICK_MS, () => {
    void fall($)
  })
}

/** The Tetris game's hooks: its command, pane and keys. */
export function registerTetris(on: On): void {
  on('command.run', { command: COMMAND }, async $ => {
    if (isFresh(await read($, gameAtom))) {
      await startNewGame($)
    }
    const { isPlaced } = await openPane($)
    return {
      text: isPlaced
        ? 'Tetris is open: arrows or a d w s to move, space or x to drop, p to pause, n for a new game.'
        : 'The Tetris pane could not be placed on this surface.',
    }
  }).catch(() => ({ text: 'Tetris could not start. Run /tetris again.' }))

  // The arrow keys and space play while the pane has the keyboard; with a
  // modifier held they keep their usual meaning.
  for (const [key, move] of Object.entries(moveKeys)) {
    on('ui.key', { component: 'Pane', requestId: PANE, key }, async ($, e, next) => {
      if (e.ctrl || e.shift || e.meta) {
        return next(e)
      }
      await act($, game => move(game, cryptoRandom))
      return {}
    })
  }

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text, Button } = $.ui.resolve(e)
    const game = await read($, gameAtom)
    const k = cellScale(e.props.bodyColumns, e.props.scroll.bodyRows)
    const colors = boardColors(game)
    const preview = previewColors(game.next)
    const status = statusLine(game, e.props.isFocused)

    const cell = (key: string, color: string) => (
      <Box key={key} width={2 * k} height={k} backgroundColor={color}>
        <Text backgroundColor={color}>{' '}</Text>
      </Box>
    )

    return (
      <Box flexDirection="column" gap={1}>
        <Box flexDirection="row" gap={2}>
          <Box flexDirection="column" alignSelf="flex-start" backgroundColor={BOARD_COLOR} mono>
            {Array.from({ length: ROWS }, (_, r) => (
              <Box flexDirection="row">
                {colors
                  .slice(r * COLUMNS, (r + 1) * COLUMNS)
                  .map((color, c) => cell(`cell-${r * COLUMNS + c}`, color))}
              </Box>
            ))}
          </Box>

          <Box flexDirection="column" alignSelf="flex-start">
            <Text bold>Score {game.score}</Text>
            <Text>Lines {game.lines}</Text>
            <Text>Level {game.level}</Text>
            <Text dimColor>Best {game.best}</Text>
            <Text bold>Next</Text>
            <Box flexDirection="column" backgroundColor={BOARD_COLOR} alignSelf="flex-start" mono>
              {[0, 1].map(r => (
                <Box flexDirection="row">
                  {preview
                    .slice(r * PREVIEW_COLUMNS, (r + 1) * PREVIEW_COLUMNS)
                    .map((color, c) => cell(`next-${r * PREVIEW_COLUMNS + c}`, color))}
                </Box>
              ))}
            </Box>
          </Box>
        </Box>

        <Text bold={'bold' in status} color={'color' in status ? status.color : undefined} dimColor={'dimColor' in status}>
          {status.text}
        </Text>

        <Box flexDirection="row" gap={1}>
          <Button key="left" label="← a" hotkey="a" onPress={() => act($, g => moveLeft(g))} />
          <Button key="right" label="→ d" hotkey="d" onPress={() => act($, g => moveRight(g))} />
          <Button key="rotate" label="↻ w" hotkey="w" autoFocus onPress={() => act($, g => rotate(g))} />
          <Button key="soft" label="↓ s" hotkey="s" onPress={() => act($, g => softDrop(g, cryptoRandom))} />
          <Button key="drop" label="⤓ x" hotkey="x" onPress={() => act($, g => hardDrop(g, cryptoRandom))} />
        </Box>
        <Box flexDirection="row" gap={1}>
          <Button
            key="pause"
            label={game.isPaused ? 'Resume (p)' : 'Pause (p)'}
            hotkey="p"
            onPress={() => act($, g => togglePause(g))}
          />
          <Button key="new" label="New game (n)" hotkey="n" onPress={() => startNewGame($)} />
        </Box>
      </Box>
    )
  })
}
