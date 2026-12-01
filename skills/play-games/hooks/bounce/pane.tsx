import { atom, read, update } from 'claude-code'
import type { EngineInterface, On } from 'claude-code'
import type { Bounce } from '../../types'
import { centeredWidth } from '../layout'
import {
  boardRuns, cellScale, COLUMNS, launch, movePaddle, newBounce, stepMs, tick, togglePause,
} from './game'

export const PANE_BOUNCE = 'play-bounce'
const PANE = PANE_BOUNCE
const POLL_MS = 25
const PADDLE_STEP = 2
const EMPTY: Bounce = {
  bricks: [], paddle: 0, ball: { x: 0, y: 0, dx: 1, dy: -1 }, isServing: true,
  score: 0, best: 0, lives: 3, level: 1, isOver: false, isPaused: false,
}
const gameAtom = atom({ plugin: 'play', key: 'bounce' } as const, EMPTY, { shape: 'bounce-1' })
let lastStepAt: number | null = null
let stepping = false
let running = false

async function loadBest($: EngineInterface): Promise<number> {
  try {
    const best = Number(await $.store.get('bestBounce'))
    return Number.isFinite(best) && best > 0 ? best : 0
  } catch { return 0 }
}

async function startNewGame($: EngineInterface): Promise<void> {
  const best = await loadBest($)
  await update($, gameAtom, old => newBounce(Math.max(best, old.best)))
  lastStepAt = null
  running = true
}

async function advance($: EngineInterface): Promise<void> {
  if (!running || stepping) return
  stepping = true
  try {
    const pane = (await $.ui.panes()).find(p => p.id === PANE)
    if (!pane) { running = false; lastStepAt = null; return }
    if (!pane.isFocused) { lastStepAt = null; return }
    const game = await read($, gameAtom)
    if (game.bricks.length === 0 || game.isOver || game.isPaused || game.isServing) {
      lastStepAt = null
      return
    }
    const now = await $.clock.now()
    if (lastStepAt === null || now < lastStepAt) { lastStepAt = now; return }
    if (now - lastStepAt < stepMs(game.level)) return
    // Never catch up after a slow callback: one step keeps controls responsive.
    lastStepAt = now
    const after = await update($, gameAtom, current => tick(current))
    if (after.best > game.best) {
      try { await $.store.set('bestBounce', after.best) } catch { /* Keep the session best. */ }
    }
  } catch {
    lastStepAt = null
  } finally { stepping = false }
}

/** Moves the paddle by `step` cells; a serving ball rides along. */
export async function nudgePaddle($: EngineInterface, step: number): Promise<void> {
  await update($, gameAtom, game => movePaddle(game, step))
}

/** Launches a serving ball; does nothing while it is already moving. */
export async function launchBall($: EngineInterface): Promise<void> {
  lastStepAt = null
  await update($, gameAtom, game => launch(game))
}

export async function startBounce($: EngineInterface): Promise<void> {
  await $.command.register({
    name: 'bounce',
    description: 'Play bounce ball (brick breaker) in a pane beside the chat',
  })
  lastStepAt = null
  running = false
  $.clock.every(POLL_MS, () => { void advance($) })
}

export async function openBounce($: EngineInterface): Promise<{ text: string }> {
  if ((await read($, gameAtom)).bricks.length === 0) await startNewGame($)
  const { isPlaced } = await $.ui.open({ id: PANE, title: 'Bounce', focus: true })
  running = isPlaced
  return { text: isPlaced
    ? 'Bounce is open: arrow keys or a d move the paddle, Space or ↑ launches, p pauses, n for a new game.'
    : 'The Bounce pane could not be placed on this surface.' }
}

export function registerBounce(on: On): void {
  on('command.run', { command: 'bounce' }, async $ => openBounce($)).catch(() => ({
    text: 'Bounce could not start. Run /bounce again.',
  }))
  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text, Button } = $.ui.resolve(e)
    const game = await read($, gameAtom)
    const k = cellScale(e.props.bodyColumns, e.props.scroll.bodyRows)
    const rows = boardRuns(game)
    const status = game.isOver ? 'Game over. Press n for a new game.'
      : game.isPaused ? 'Paused. Press p to resume.'
      : !e.props.isFocused ? 'Focus this pane to play; the game waits meanwhile.'
      : game.isServing ? 'Press Space or ↑ to launch.'
      : 'Arrows or a d move the paddle.'
    return (
      <Box flexDirection="column" gap={1}>
        <Box flexDirection="row" gap={3}>
          <Text bold>Score {game.score}</Text>
          <Text>Lives {game.lives}</Text>
          <Text>Level {game.level}</Text>
          <Text dimColor>Best {game.best}</Text>
        </Box>
        <Box
          flexDirection="column"
          alignSelf="center"
          alignItems="center"
          width={centeredWidth(COLUMNS * 2 * k, e.props.bodyColumns)}
        >
          {rows.flatMap((runs, row) => Array.from({ length: k }, (_, line) => (
            <Box key={`row-${row}-${line}`} flexDirection="row">
              {runs.map((run, i) => (
                <Text key={`run-${i}`} backgroundColor={run.color}>{' '.repeat(run.length * 2 * k)}</Text>
              ))}
            </Box>
          )))}
        </Box>
        <Text bold={game.isOver} color={game.isOver ? 'error' : undefined}>{status}</Text>
        <Box flexDirection="row" gap={1}>
          <Button key="left" label="← a" hotkey="a" autoFocus
            onPress={() => nudgePaddle($, -PADDLE_STEP)} />
          <Button key="right" label="→ d" hotkey="d" onPress={() => nudgePaddle($, PADDLE_STEP)} />
          <Button key="launch" label="Launch (w)" hotkey="w" onPress={() => launchBall($)} />
        </Box>
        <Box flexDirection="row" gap={1}>
          <Button key="pause" label={game.isPaused ? 'Resume (p)' : 'Pause (p)'} hotkey="p"
            onPress={async () => { lastStepAt = null; await update($, gameAtom, togglePause) }} />
          <Button key="new" label="New game (n)" hotkey="n" onPress={() => startNewGame($)} />
        </Box>
      </Box>
    )
  })
}
