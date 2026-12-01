import { atom, read, update } from 'claude-code'
import type { EngineInterface, On } from 'claude-code'
import type { Direction, TicTacGo } from '../../types'
import { centeredWidth } from '../layout'
import { lines, loadLevel, newTicTacGo, nextLevel, previousLevel, reset, step, undo } from './game'
import { LEVELS } from './levels'
import {
  BOARD_COLOR, boardWidth, cellArt, cellHeight, cellLook, cellWidth, FRAME, gridOf, LINE,
} from './look'

export const PANE_TICTACGO = 'play-tictacgo'
const PANE = PANE_TICTACGO
const PROGRESS_KEY = 'progressTicTacGo'
const COUNT = LEVELS.length
/** `cells` is empty until a game has been started. */
const EMPTY: TicTacGo = newTicTacGo(COUNT)
const gameAtom = atom({ plugin: 'play', key: 'tictacgo' } as const, EMPTY, { shape: 'tictacgo-1' })
const MOVES = [
  { key: 'up', hotkey: 'w', label: '↑ w' },
  { key: 'left', hotkey: 'a', label: '← a' },
  { key: 'down', hotkey: 's', label: '↓ s' },
  { key: 'right', hotkey: 'd', label: '→ d' },
] as const satisfies readonly { key: Direction; hotkey: string; label: string }[]

type Progress = Pick<TicTacGo, 'solved' | 'best'>
const NO_PROGRESS: Progress = EMPTY
let savedProgress = JSON.stringify({ solved: NO_PROGRESS.solved, best: NO_PROGRESS.best })

const progressText = (game: Progress): string => JSON.stringify({ solved: game.solved, best: game.best })

const fewest = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.floor(value) : null

async function loadProgress($: EngineInterface): Promise<Progress> {
  try {
    const raw: unknown = JSON.parse(String(await $.store.get(PROGRESS_KEY)))
    const stored = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
    const solved = Array.isArray(stored.solved) ? stored.solved : []
    const best = Array.isArray(stored.best) ? stored.best : []
    return {
      solved: Array.from({ length: COUNT }, (_, i) => solved[i] === true),
      best: Array.from({ length: COUNT }, (_, i) => fewest(best[i])),
    }
  } catch { return NO_PROGRESS }
}

/** Saves the progress when a move has changed it; a failing store keeps the session's progress. */
async function saveProgress($: EngineInterface, game: Progress): Promise<void> {
  const text = progressText(game)
  if (text === savedProgress) return
  savedProgress = text
  try { await $.store.set(PROGRESS_KEY, text) } catch { /* Keep the session's progress. */ }
}

/** Runs a change of the stored game and saves the progress it may have changed. */
async function change($: EngineInterface, apply: (game: TicTacGo) => TicTacGo): Promise<void> {
  await saveProgress($, await update($, gameAtom, apply))
}

async function startGame($: EngineInterface): Promise<void> {
  const stored = await loadProgress($)
  savedProgress = progressText(stored)
  await update($, gameAtom, old => loadLevel({ ...old, ...stored }, 0))
}

/** One step of the player in a direction, pushing a tile when one is in the way. */
export async function stepPlayer($: EngineInterface, dir: Direction): Promise<void> {
  await change($, game => step(game, dir))
}

/** Takes back the last move. */
export async function undoMove($: EngineInterface): Promise<void> {
  await change($, undo)
}

export async function startTicTacGo($: EngineInterface): Promise<void> {
  await $.command.register({
    name: 'tictacgo',
    description: 'Play Tic-Tac-Go, a push puzzle: line up three Os, never three Xs',
    aliases: ['ttg'],
  })
}

export async function openTicTacGo($: EngineInterface): Promise<{ text: string }> {
  if ((await read($, gameAtom)).cells.length === 0) await startGame($)
  const { isPlaced } = await $.ui.open({ id: PANE, title: 'Tic-Tac-Go', focus: true })
  return { text: isPlaced
    ? 'Tic-Tac-Go is open: arrows or w a s d move and push, u undo, r reset, [ and ] change level.'
    : 'The Tic-Tac-Go pane could not be placed on this surface.' }
}

function statusLine(game: TicTacGo): { text: string; color?: 'success' | 'error' } {
  if (game.status === 'won') {
    const moves = `${game.moves} ${game.moves === 1 ? 'move' : 'moves'}`
    return { text: `Solved in ${moves}! Press ] or Next for the next level.`, color: 'success' }
  }
  if (game.status === 'lost') {
    return { text: 'Three Xs lined up. Press u to undo or r to reset.', color: 'error' }
  }
  return { text: 'Line up three Os (you count as one); never three Xs. Arrows or w a s d move, u undo, r reset.' }
}

export function registerTicTacGo(on: On): void {
  on('command.run', { command: 'tictacgo' }, async $ => openTicTacGo($)).catch(() => ({
    text: 'Tic-Tac-Go could not start. Run /tictacgo again.',
  }))
  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text, Button } = $.ui.resolve(e)
    const stored = await read($, gameAtom)
    const game = stored.cells.length > 0 ? stored : loadLevel(stored, 0)
    const level = LEVELS[game.level] ?? LEVELS[0]!
    const { width, height } = gridOf(game)
    const k = cellHeight(e.props.bodyColumns, e.props.scroll.bodyRows, width, height)
    const size = { width: cellWidth(k), height: k }
    const found = lines(game.cells, width, height, game.player)
    const best = game.best[game.level] ?? null
    const status = statusLine(game)
    return (
      <Box flexDirection="column" gap={1}>
        <Text bold>{`Tic-Tac-Go   Level ${game.level + 1}/${COUNT}: ${level.name}   Moves ${game.moves}   Par ${level.par}   Best ${best ?? '-'}   Solved ${game.solved.filter(Boolean).length}/${COUNT}`}</Text>
        <Box
          flexDirection="column"
          alignSelf="center"
          alignItems="center"
          width={centeredWidth(boardWidth(k, width), e.props.bodyColumns)}
          backgroundColor={BOARD_COLOR}
          paddingX={FRAME.columns}
          paddingY={FRAME.rows}
          rowGap={LINE}
        >
          {Array.from({ length: height }, (_, row) => (
            <Box key={`row-${row}`} flexDirection="row" columnGap={LINE}>
              {Array.from({ length: width }, (_, col) => {
                const cell = row * width + col
                const look = cellLook(game, cell, found)
                const art = cellArt(look.kind, size) ?? [[{ text: look.text, color: look.fg }]]
                return (
                  <Box key={`cell-${cell}`} width={size.width} height={k} backgroundColor={look.bg}
                    flexDirection="column" justifyContent="center" alignItems="center">
                    {art.map((segments, line) => (
                      <Box key={`line-${line}`} flexDirection="row">
                        {segments.map((segment, part) => (
                          <Text key={`part-${part}`} bold={look.bold} color={segment.color} backgroundColor={look.bg}>
                            {segment.text}
                          </Text>
                        ))}
                      </Box>
                    ))}
                  </Box>
                )
              })}
            </Box>
          ))}
        </Box>
        <Text color={status.color} dimColor={status.color === undefined} bold={status.color !== undefined}>
          {status.text}
        </Text>
        <Box flexDirection="column">
          <Box flexDirection="row" flexWrap="wrap">
            {MOVES.map(move => (
              <Button key={move.key} label={move.label} hotkey={move.hotkey}
                autoFocus={move.key === 'up' ? true : undefined}
                onPress={() => stepPlayer($, move.key)} />
            ))}
          </Box>
          <Box flexDirection="row" flexWrap="wrap">
            <Button key="undo" label="Undo (u)" hotkey="u" onPress={() => undoMove($)} />
            <Button key="reset" label="Reset (r)" hotkey="r" onPress={() => change($, old => reset(old))} />
            <Button key="prev" label="[ Prev" hotkey="[" onPress={() => change($, old => previousLevel(old))} />
            <Button key="next" label="Next ]" hotkey="]" onPress={() => change($, old => nextLevel(old))} />
          </Box>
        </Box>
      </Box>
    )
  })
}
