import { atom, read, update } from 'claude-code'
import type { EngineInterface, On } from 'claude-code'
import type { TicTacToe } from '../../types'
import { centeredWidth } from '../layout'
import { cryptoRandom } from '../shared/random'
import {
  computerMove, moveCursor, newRound, newTicTacToe, place, swapSides, toggleLevel,
} from './game'
import { BOARD_COLOR, boardWidth, cellHeight, cellLook, cellWidth, FRAME, LINE, markArt } from './look'

export const PANE_TICTACTOE = 'play-tictactoe'
const PANE = PANE_TICTACTOE
const TALLY_KEY = 'tallyTicTacToe'
const NO_TALLY: TicTacToe['tally'] = { wins: 0, losses: 0, draws: 0 }
/** `cells` is empty until a game has been started. */
const EMPTY: TicTacToe = { ...newTicTacToe(NO_TALLY, 'hard', 'X'), cells: [] }
const gameAtom = atom({ plugin: 'play', key: 'tictactoe' } as const, EMPTY, { shape: 'tictactoe-1' })
const ROWS = [0, 1, 2]
const KEYPAD: readonly (readonly number[])[] = [[1, 2, 3], [4, 5, 6], [7, 8, 9]]
const MOVES = [
  { key: 'up', hotkey: 'w', label: '↑ w', row: -1, col: 0 },
  { key: 'left', hotkey: 'a', label: '← a', row: 0, col: -1 },
  { key: 'down', hotkey: 's', label: '↓ s', row: 1, col: 0 },
  { key: 'right', hotkey: 'd', label: '→ d', row: 0, col: 1 },
] as const
let savedTally = JSON.stringify(NO_TALLY)

const count = (value: unknown): number =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0

async function loadTally($: EngineInterface): Promise<TicTacToe['tally']> {
  try {
    const raw: unknown = JSON.parse(String(await $.store.get(TALLY_KEY)))
    const stored = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
    return { wins: count(stored.wins), losses: count(stored.losses), draws: count(stored.draws) }
  } catch { return NO_TALLY }
}

/** Saves the tally when a game has changed it; a failing store keeps the session's count. */
async function saveTally($: EngineInterface, tally: TicTacToe['tally']): Promise<void> {
  const text = JSON.stringify(tally)
  if (text === savedTally) return
  savedTally = text
  try { await $.store.set(TALLY_KEY, text) } catch { /* Keep the session count. */ }
}

/** Runs a change of the stored game and saves the tally it may have changed. */
async function change($: EngineInterface, step: (game: TicTacToe) => TicTacToe): Promise<void> {
  await saveTally($, (await update($, gameAtom, step)).tally)
}

async function startNewGame($: EngineInterface): Promise<void> {
  const stored = await loadTally($)
  savedTally = JSON.stringify(stored)
  await update($, gameAtom, old => {
    const tally = {
      wins: Math.max(stored.wins, old.tally.wins),
      losses: Math.max(stored.losses, old.tally.losses),
      draws: Math.max(stored.draws, old.tally.draws),
    }
    return newRound(tally, old.level, old.player, cryptoRandom)
  })
}

/** Moves the cursor by a row and column step, staying on the board. */
export async function moveMark($: EngineInterface, row: number, col: number): Promise<void> {
  await change($, game => moveCursor(game, row, col))
}

/** Places the person's mark on a cell; the computer answers in the same step. */
async function placeAt($: EngineInterface, cell: number | null): Promise<void> {
  await change($, game => {
    const target = cell ?? game.cursor
    const placed = place(game, target)
    return placed === game ? game : computerMove({ ...placed, cursor: target }, cryptoRandom)
  })
}

/** Places the person's mark on the cursor cell. */
export async function placeAtCursor($: EngineInterface): Promise<void> {
  await placeAt($, null)
}

export async function startTicTacToe($: EngineInterface): Promise<void> {
  await $.command.register({
    name: 'tictactoe',
    description: 'Play tic-tac-toe against the computer in a pane beside the chat',
    aliases: ['ttt'],
  })
}

export async function openTicTacToe($: EngineInterface): Promise<{ text: string }> {
  if ((await read($, gameAtom)).cells.length === 0) await startNewGame($)
  const { isPlaced } = await $.ui.open({ id: PANE, title: 'Tic-tac-toe', focus: true })
  return { text: isPlaced
    ? 'Tic-tac-toe is open: arrows or w a s d choose a cell, Enter, Space or e place, 1 to 9 place directly, l changes the level, x swaps sides, n for a new game.'
    : 'The Tic-tac-toe pane could not be placed on this surface.' }
}

function statusLine(game: TicTacToe): { text: string; color?: 'success' | 'error' } {
  if (game.winner === 'draw') return { text: 'A draw. Press n for a new game.' }
  if (game.winner === game.player) return { text: 'You win! Press n for a new game.', color: 'success' }
  if (game.winner !== null) return { text: 'The computer wins. Press n for a new game.', color: 'error' }
  if (game.turn !== game.player) return { text: 'Computer is thinking...' }
  return { text: 'Your move: arrows or w a s d to choose, Enter or Space to place, or press 1 to 9.' }
}

export function registerTicTacToe(on: On): void {
  on('command.run', { command: 'tictactoe' }, async $ => openTicTacToe($)).catch(() => ({
    text: 'Tic-tac-toe could not start. Run /tictactoe again.',
  }))
  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text, Button } = $.ui.resolve(e)
    const stored = await read($, gameAtom)
    const game = stored.cells.length === 9 ? stored : newTicTacToe(stored.tally, stored.level, stored.player)
    const { tally } = game
    const k = cellHeight(e.props.bodyColumns, e.props.scroll.bodyRows)
    const size = { width: cellWidth(k), height: k }
    const status = statusLine(game)
    return (
      <Box flexDirection="column" gap={1}>
        <Text bold>{`Tic-tac-toe   You: ${game.player}   Wins ${tally.wins}   Losses ${tally.losses}   Draws ${tally.draws}   Level: ${game.level === 'easy' ? 'Easy' : 'Hard'}`}</Text>
        <Box
          flexDirection="column"
          alignSelf="center"
          alignItems="center"
          width={centeredWidth(boardWidth(k), e.props.bodyColumns)}
          backgroundColor={BOARD_COLOR}
          paddingX={FRAME.columns}
          paddingY={FRAME.rows}
          rowGap={LINE}
        >
          {ROWS.map(row => (
            <Box key={`row-${row}`} flexDirection="row" columnGap={LINE}>
              {ROWS.map(col => {
                const cell = row * 3 + col
                const look = cellLook(game, cell)
                const mark = game.cells[cell] ?? ''
                const art = mark === '' ? null : markArt(mark, size)
                return (
                  <Box key={`cell-${cell}`} width={size.width} height={k} backgroundColor={look.bg}
                    flexDirection="column" justifyContent="center" alignItems="center">
                    {(art ?? [look.text]).map((text, line) => (
                      <Text key={`line-${line}`} bold={look.bold} color={look.fg} backgroundColor={look.bg}>{text}</Text>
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
          {KEYPAD.map(digits => (
            <Box key={`pad-${digits[0]}`} flexDirection="row">
              {digits.map(digit => (
                <Button key={`place-${digit}`} label={String(digit)} hotkey={String(digit)}
                  onPress={() => placeAt($, digit - 1)} />
              ))}
            </Box>
          ))}
        </Box>
        <Box flexDirection="column">
          <Box flexDirection="row" flexWrap="wrap">
            {MOVES.map(move => (
              <Button key={move.key} label={move.label} hotkey={move.hotkey} autoFocus={move.key === 'up' ? true : undefined}
                onPress={() => moveMark($, move.row, move.col)} />
            ))}
            <Button key="place" label="Place (e)" hotkey="e" onPress={() => placeAtCursor($)} />
          </Box>
          <Box flexDirection="row" flexWrap="wrap">
            <Button key="level" label={game.level === 'easy' ? 'Level: Easy (l)' : 'Level: Hard (l)'} hotkey="l"
              onPress={() => change($, toggleLevel)} />
            <Button key="swap" label="Swap sides (x)" hotkey="x"
              onPress={() => change($, old => swapSides(old, cryptoRandom))} />
            <Button key="new" label="New game (n)" hotkey="n" onPress={() => startNewGame($)} />
          </Box>
        </Box>
      </Box>
    )
  })
}
