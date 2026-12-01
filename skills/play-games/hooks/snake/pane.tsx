import { atom, read, update } from 'claude-code'
import type { EngineInterface, On } from 'claude-code'
import type { Direction, Snake } from '../../types'
import { cryptoRandom } from '../shared/random'
import { centeredWidth } from '../layout'
import { boardRuns, cellScale, COLUMNS, newSnake, stepMs, steer, tick, togglePause } from './game'

export const PANE_SNAKE = 'play-snake'
const PANE = PANE_SNAKE
const EMPTY: Snake = {
  body: [], direction: 'right', turns: [], food: null, score: 0, best: 0,
  isOver: false, hasWon: false, isPaused: false,
}
const gameAtom = atom({ plugin: 'play', key: 'snake' } as const, EMPTY, { shape: 'snake-1' })
const CONTROLS: readonly { dir: Direction; key: string; label: string }[] = [
  { dir: 'up', key: 'w', label: '↑ w' }, { dir: 'left', key: 'a', label: '← a' },
  { dir: 'down', key: 's', label: '↓ s' }, { dir: 'right', key: 'd', label: '→ d' },
]
let lastStepAt: number | null = null
let stepping = false
let running = false

async function loadBest($: EngineInterface): Promise<number> {
  try {
    const best = Number(await $.store.get('bestSnake'))
    return Number.isFinite(best) && best > 0 ? best : 0
  } catch { return 0 }
}

async function startNewGame($: EngineInterface): Promise<void> {
  const best = await loadBest($)
  await update($, gameAtom, old => newSnake(Math.max(best, old.best), cryptoRandom))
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
    if (game.body.length === 0 || game.isOver || game.isPaused) {
      lastStepAt = null
      return
    }
    const now = await $.clock.now()
    if (lastStepAt === null || now < lastStepAt) { lastStepAt = now; return }
    if (now - lastStepAt < stepMs(game.score)) return
    // Never catch up after a slow callback: one step keeps controls responsive.
    lastStepAt = now
    const after = await update($, gameAtom, current => tick(current, cryptoRandom))
    if (after.best > game.best) {
      try { await $.store.set('bestSnake', after.best) } catch { /* Keep the session best. */ }
    }
  } catch {
    lastStepAt = null
  } finally { stepping = false }
}

/** Turns the snake; a turn it cannot take yet waits in its queue. */
export async function steerSnake($: EngineInterface, direction: Direction): Promise<void> {
  await update($, gameAtom, game => steer(game, direction))
}

export async function startSnake($: EngineInterface): Promise<void> {
  await $.command.register({ name: 'snake', description: 'Play Snake in a pane beside the chat' })
  lastStepAt = null
  running = false
  $.clock.every(50, () => { void advance($) })
}

export async function openSnake($: EngineInterface): Promise<{ text: string }> {
  if ((await read($, gameAtom)).body.length === 0) await startNewGame($)
  const { isPlaced } = await $.ui.open({ id: PANE, title: 'Snake', focus: true })
  running = isPlaced
  return { text: isPlaced
    ? 'Snake is open: arrow keys or w a s d to steer, p to pause, n for a new game.'
    : 'The Snake pane could not be placed on this surface.' }
}

export function registerSnake(on: On): void {
  on('command.run', { command: 'snake' }, async $ => openSnake($)).catch(() => ({
    text: 'Snake could not start. Run /snake again.',
  }))
  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text, Button } = $.ui.resolve(e)
    const game = await read($, gameAtom)
    const k = cellScale(e.props.bodyColumns, e.props.scroll.bodyRows)
    const rows = boardRuns(game)
    const status = game.hasWon ? 'You filled the board! Press n for a new game.'
      : game.isOver ? 'Game over. Press n for a new game.'
      : game.isPaused ? 'Paused. Press p to resume.'
      : !e.props.isFocused ? 'Focus this pane to play; the game waits meanwhile.'
      : 'Eat the orange food. Avoid the walls and your tail.'
    return (
      <Box flexDirection="column" gap={1}>
        <Box flexDirection="row" gap={2}>
          <Text bold>Score {game.score}</Text><Text dimColor>Best {game.best}</Text>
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
        <Text bold={game.isOver} color={game.hasWon ? 'success' : game.isOver ? 'error' : undefined}>{status}</Text>
        <Box flexDirection="row" gap={1}>
          {CONTROLS.map(control => (
            <Button key={`move-${control.dir}`} label={control.label} hotkey={control.key}
              autoFocus={control.dir === 'up' ? true : undefined} onPress={() => steerSnake($, control.dir)} />
          ))}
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
