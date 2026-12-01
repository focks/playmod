import { atom, read, update } from 'claude-code'
import type { EngineInterface, On } from 'claude-code'
import type { Pong } from '../../types'
import { centeredWidth } from '../layout'
import {
  boardRuns, cellScale, COLUMNS, movePlayer, newPong, serve, STEP_MS, tick, togglePause, WIN_SCORE,
} from './game'

export const PANE_PONG = 'play-pong'
const PANE = PANE_PONG
const POLL_MS = 25
/** `player` is -1 until a game has been started. */
const EMPTY: Pong = {
  player: -1, computer: -1, ball: { x: 0, y: 0, dx: 1, dy: -1 },
  playerScore: 0, computerScore: 0, isServing: true, server: 'player',
  wins: 0, isOver: false, isPaused: false,
}
const gameAtom = atom({ plugin: 'play', key: 'pong' } as const, EMPTY, { shape: 'pong-1' })
let lastStepAt: number | null = null
let stepping = false
let running = false

async function loadWins($: EngineInterface): Promise<number> {
  try {
    const wins = Number(await $.store.get('winsPong'))
    return Number.isFinite(wins) && wins > 0 ? wins : 0
  } catch { return 0 }
}

async function startNewGame($: EngineInterface): Promise<void> {
  const wins = await loadWins($)
  await update($, gameAtom, old => newPong(Math.max(wins, old.wins)))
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
    const waitsForPlayer = game.isServing && game.server === 'player'
    if (game.player < 0 || game.isOver || game.isPaused || waitsForPlayer) {
      lastStepAt = null
      return
    }
    const now = await $.clock.now()
    if (lastStepAt === null || now < lastStepAt) { lastStepAt = now; return }
    if (now - lastStepAt < STEP_MS) return
    // Never catch up after a slow callback: one step keeps controls responsive.
    lastStepAt = now
    const after = await update($, gameAtom, current => tick(current))
    if (after.wins > game.wins) {
      try { await $.store.set('winsPong', after.wins) } catch { /* Keep the session count. */ }
    }
  } catch {
    lastStepAt = null
  } finally { stepping = false }
}

/** Moves the player's paddle by `step` rows; a waiting ball rides along. */
export async function nudgePlayer($: EngineInterface, step: number): Promise<void> {
  await update($, gameAtom, game => movePlayer(game, step))
}

/** Serves a waiting ball when the player is the server; does nothing otherwise. */
export async function servePong($: EngineInterface): Promise<void> {
  lastStepAt = null
  await update($, gameAtom, game => serve(game))
}

export async function startPong($: EngineInterface): Promise<void> {
  await $.command.register({
    name: 'pong',
    description: 'Play Pong against the computer in a pane beside the chat',
  })
  lastStepAt = null
  running = false
  $.clock.every(POLL_MS, () => { void advance($) })
}

export async function openPong($: EngineInterface): Promise<{ text: string }> {
  if ((await read($, gameAtom)).player < 0) await startNewGame($)
  const { isPlaced } = await $.ui.open({ id: PANE, title: 'Pong', focus: true })
  running = isPlaced
  return { text: isPlaced
    ? 'Pong is open: arrow keys or w s move your paddle, Space or e serves, p pauses, n for a new game.'
    : 'The Pong pane could not be placed on this surface.' }
}

function statusLine(game: Pong, isFocused: boolean): string {
  if (game.isOver) {
    return game.playerScore > game.computerScore
      ? 'You win! Press n to play again.'
      : 'The computer wins. Press n to play again.'
  }
  if (game.isPaused) return 'Paused. Press p to resume.'
  if (!isFocused) return 'Focus this pane to play; the game waits meanwhile.'
  if (game.isServing && game.server === 'player') return 'Press Space or e to serve.'
  return 'Arrows or w s move your paddle.'
}

export function registerPong(on: On): void {
  on('command.run', { command: 'pong' }, async $ => openPong($)).catch(() => ({
    text: 'Pong could not start. Run /pong again.',
  }))
  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text, Button } = $.ui.resolve(e)
    const game = await read($, gameAtom)
    const k = cellScale(e.props.bodyColumns, e.props.scroll.bodyRows)
    const rows = boardRuns(game)
    const won = game.isOver && game.playerScore > game.computerScore
    return (
      <Box flexDirection="column" gap={1}>
        <Box flexDirection="row" gap={3}>
          <Text bold>You {game.playerScore}</Text>
          <Text bold>Computer {game.computerScore}</Text>
          <Text>First to {WIN_SCORE}</Text>
          <Text dimColor>Wins {game.wins}</Text>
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
        <Text
          bold={game.isOver}
          color={game.isOver ? (won ? 'success' : 'error') : undefined}
        >{statusLine(game, e.props.isFocused)}</Text>
        <Box flexDirection="row" gap={1}>
          <Button key="up" label="↑ w" hotkey="w" autoFocus onPress={() => nudgePlayer($, -1)} />
          <Button key="down" label="↓ s" hotkey="s" onPress={() => nudgePlayer($, 1)} />
          <Button key="serve" label="Serve (e)" hotkey="e" onPress={() => servePong($)} />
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
