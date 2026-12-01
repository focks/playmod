import { atom, read, update } from 'claude-code'
import type { EngineInterface, On } from 'claude-code'

import type { Direction, Game, Hint } from '../../types'
import { cellsKey, cryptoRandom, DIRECTIONS, newGame, play, SIZE } from './game'
import { askForHint } from './hint'
import { BOARD_COLOR, numberArt, TILE_GAP, tileColor, tileSize } from './tile'

export const PANE_2048 = 'playmod-2048'
const PANE = PANE_2048
const COMMAND = '2048'
const BEST_KEY = 'best2048'

const EMPTY_GAME: Game = {
  cells: Array(SIZE * SIZE).fill(0),
  score: 0,
  best: 0,
  hasWon: false,
  isOver: false,
}
const IDLE: Hint = { status: 'idle' }

// Bump a tag when its type's fields change: a value stored under another tag
// is read as the initial value, and stored values outlive a reload.
const gameAtom = atom({ plugin: 'playmod', key: 'game2048' } as const, EMPTY_GAME, {
  shape: 'game-1',
})
const hintAtom = atom({ plugin: 'playmod', key: 'hint2048' } as const, IDLE, {
  shape: 'hint-1',
})

const ARROWS: Record<Direction, string> = { up: '↑', left: '←', down: '↓', right: '→' }
const CONTROLS: readonly { dir: Direction; hotkey: string }[] = [
  { dir: 'up', hotkey: 'w' },
  { dir: 'left', hotkey: 'a' },
  { dir: 'down', hotkey: 's' },
  { dir: 'right', hotkey: 'd' },
]

const isFresh = (game: Game): boolean => game.cells.every(v => v === 0)

// The best score is kept across sessions; a store that fails costs only that.
async function loadBest($: EngineInterface): Promise<number> {
  try {
    const stored = Number(await $.store.get(BEST_KEY))
    return Number.isFinite(stored) ? stored : 0
  } catch {
    return 0
  }
}

async function saveBest($: EngineInterface, game: Game): Promise<void> {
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
  await update($, gameAtom, old => newGame(Math.max(best, old.best), cryptoRandom))
  await update($, hintAtom, () => IDLE)
}

async function move($: EngineInterface, dir: Direction): Promise<void> {
  const before = cellsKey((await read($, gameAtom)).cells)
  const after = await update($, gameAtom, game => play(game, dir, cryptoRandom))
  if (cellsKey(after.cells) !== before) {
    await update($, hintAtom, () => IDLE)
    await saveBest($, after)
  }
}

async function requestHint($: EngineInterface): Promise<void> {
  const game = await read($, gameAtom)
  const forCells = cellsKey(game.cells)
  const hint = await read($, hintAtom)
  // A hint already shown for this board is kept; a failed or stuck one is asked again.
  if (game.isOver || (hint.status === 'ready' && hint.forCells === forCells)) {
    return
  }
  await update($, hintAtom, (): Hint => ({ status: 'thinking', forCells }))
  const answer = await askForHint($, game.cells).catch(
    (error: unknown): Hint => ({
      status: 'error',
      forCells,
      message: `Hint failed: ${error instanceof Error ? error.message : String(error)}`,
    }),
  )
  // A move made while Claude was thinking makes the answer stale: drop it.
  await update($, hintAtom, now =>
    now.status === 'thinking' && now.forCells === forCells ? answer : now,
  )
}

function openPane($: EngineInterface) {
  return $.ui.open({ id: PANE, title: '2048', focus: true })
}

const hintLine = (hint: Hint): string => {
  switch (hint.status) {
    case 'idle':
      return 'Press the bulb (h) and Claude will suggest the next move.'
    case 'thinking':
      return 'Claude is thinking about the board...'
    case 'ready':
      return `${hint.source === 'claude' ? 'Claude' : 'Local search'} suggests ${ARROWS[hint.move]} ${hint.move}${hint.reason ? `: ${hint.reason}` : ''}`
    case 'error':
      return hint.message
  }
}

/** Adds the /2048 command and deals the first board; run at session start. */
export async function start2048($: EngineInterface): Promise<void> {
  await $.command.register({
    name: COMMAND,
    description: 'Play 2048 in a pane; the bulb button asks Claude for the next move',
  })
  if (isFresh(await read($, gameAtom))) {
    await startNewGame($)
  }
}

/** The 2048 game's hooks: its command, pane, keys and Claude's hints. */
export function register2048(on: On): void {
  on('command.run', { command: COMMAND }, async $ => {
    if (isFresh(await read($, gameAtom))) {
      await startNewGame($)
    }
    const { isPlaced } = await openPane($)
    return {
      text: isPlaced
        ? '2048 is open: arrow keys or w a s d to move, h for a hint from Claude, n for a new game.'
        : 'The 2048 pane could not be placed on this surface.',
    }
  }).catch(() => ({ text: '2048 could not start. Run /2048 again.' }))

  // Arrow keys move the tiles while the pane has the keyboard; with a modifier
  // held they keep their usual meaning.
  for (const dir of DIRECTIONS) {
    on('ui.key', { component: 'Pane', requestId: PANE, key: dir }, async ($, e, next) => {
      if (e.ctrl || e.shift || e.meta) {
        return next(e)
      }
      await move($, dir)
      return {}
    })
  }

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text, Button } = $.ui.resolve(e)
    const game = await read($, gameAtom)
    const hint = await read($, hintAtom)
    const current = cellsKey(game.cells)
    const shown: Hint = hint.status !== 'idle' && hint.forCells !== current ? IDLE : hint
    const suggested = shown.status === 'ready' ? shown.move : null
    const tile = tileSize(e.props.bodyColumns, e.props.scroll.bodyRows)

    return (
      <Box flexDirection="column" gap={1}>
        <Box flexDirection="row" gap={2}>
          <Text bold>Score {game.score}</Text>
          <Text dimColor>Best {game.best}</Text>
        </Box>

        <Box
          flexDirection="column"
          alignSelf="flex-start"
          backgroundColor={BOARD_COLOR}
          paddingX={TILE_GAP.columns}
          paddingY={TILE_GAP.rows}
          rowGap={TILE_GAP.rows}
          mono
        >
          {Array.from({ length: SIZE }, (_, r) => (
            <Box flexDirection="row" columnGap={TILE_GAP.columns}>
              {game.cells.slice(r * SIZE, r * SIZE + SIZE).map((value, c) => {
                const art = value === 0 ? null : numberArt(value, tile)
                const { bg, fg } = tileColor(value)
                return (
                  <Box
                    key={`tile-${r * SIZE + c}`}
                    width={tile.width}
                    height={tile.height}
                    backgroundColor={bg}
                    flexDirection="column"
                    justifyContent="center"
                    alignItems="center"
                  >
                    {art === null ? (
                      <Text bold size="title" color={fg} backgroundColor={bg}>
                        {value === 0 ? ' ' : String(value)}
                      </Text>
                    ) : (
                      art.map(line => (
                        <Text bold color={fg} backgroundColor={bg}>
                          {line}
                        </Text>
                      ))
                    )}
                  </Box>
                )
              })}
            </Box>
          ))}
        </Box>

        {game.isOver && <Text bold color="error">Game over. Press n for a new game.</Text>}
        {game.hasWon && !game.isOver && <Text bold color="success">You made 2048! Keep going.</Text>}

        <Box flexDirection="row" gap={1}>
          {CONTROLS.map(({ dir, hotkey }) => (
            <Button
              key={`move-${dir}`}
              label={`${ARROWS[dir]} ${hotkey}`}
              hotkey={hotkey}
              variant={suggested === dir ? 'primary' : undefined}
              onPress={() => move($, dir)}
            />
          ))}
        </Box>
        <Box flexDirection="row" gap={1}>
          <Button
            key="hint"
            label="💡 Hint (h)"
            hotkey="h"
            autoFocus
            onPress={() => requestHint($)}
          />
          <Button key="new" label="New game (n)" hotkey="n" onPress={() => startNewGame($)} />
        </Box>

        <Text dimColor={shown.status === 'idle'} italic={shown.status === 'thinking'}>
          {hintLine(shown)}
        </Text>
      </Box>
    )
  })
}
