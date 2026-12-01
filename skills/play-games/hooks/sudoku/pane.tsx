import { atom, read, update } from 'claude-code'
import type { EngineInterface, On } from 'claude-code'
import type { Sudoku } from '../../types'
import { cryptoRandom } from '../shared/random'
import { centeredWidth } from '../layout'
import { conflicts, enterDigit, moveSelection, newSudoku, noteDigits, revealHint, toggleNotes } from './game'
import { numberArt } from '../g2048/tile'
import { BOARD_COLOR, boardWidth, cellHeight, cellLook, cellWidth, GAP, LINE, LINE_COLOR } from './look'

export const PANE_SUDOKU = 'play-sudoku'
const PANE = PANE_SUDOKU
const EMPTY: Sudoku = {
  givens: [], cells: [], solution: [], notes: [], selected: 0,
  noteMode: false, hints: 0, isComplete: false,
}
const gameAtom = atom({ plugin: 'play', key: 'sudoku' } as const, EMPTY, { shape: 'sudoku-1' })
const BANDS = [0, 1, 2]
const DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9]
const MOVES = [
  { key: 'up', hotkey: 'w', label: '↑ w', row: -1, col: 0 },
  { key: 'left', hotkey: 'a', label: '← a', row: 0, col: -1 },
  { key: 'down', hotkey: 's', label: '↓ s', row: 1, col: 0 },
  { key: 'right', hotkey: 'd', label: '→ d', row: 0, col: 1 },
] as const

async function startNewGame($: EngineInterface): Promise<void> {
  const game = newSudoku(cryptoRandom)
  await update($, gameAtom, () => game)
}

/** Moves the selected cell by a row and column step, staying on the grid. */
export async function moveCursor($: EngineInterface, row: number, col: number): Promise<void> {
  await update($, gameAtom, game => moveSelection(game, row, col))
}

/** Enters a digit in the selected cell; 0 erases it. */
export async function enterNumber($: EngineInterface, digit: number): Promise<void> {
  await update($, gameAtom, game => enterDigit(game, digit))
}

export async function startSudoku($: EngineInterface): Promise<void> {
  await $.command.register({ name: 'sudoku', description: 'Play Sudoku in a pane with pencil notes and local hints' })
}

export async function openSudoku($: EngineInterface): Promise<{ text: string }> {
  if ((await read($, gameAtom)).cells.length === 0) await startNewGame($)
  const { isPlaced } = await $.ui.open({ id: PANE, title: 'Sudoku', focus: true })
  return { text: isPlaced
    ? 'Sudoku is open: use the arrow keys or w a s d, 1 to 9 to fill, 0 to erase, m for notes, h for a local hint, n for a new puzzle.'
    : 'The Sudoku pane could not be placed on this surface.' }
}

export function registerSudoku(on: On): void {
  on('command.run', { command: 'sudoku' }, async $ => openSudoku($)).catch(() => ({
    text: 'Sudoku could not start. Run /sudoku again.',
  }))
  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text, Button } = $.ui.resolve(e)
    const game = await read($, gameAtom)
    const clashes = conflicts(game.cells)
    const filled = game.cells.filter(digit => digit !== 0).length
    const selectedNotes = noteDigits(game.notes[game.selected] ?? 0)
    const k = cellHeight(e.props.bodyColumns, e.props.scroll.bodyRows)
    const width = cellWidth(k)
    return (
      <Box flexDirection="column" gap={1}>
        <Text bold>{`Sudoku   Filled ${filled}/81   Hints ${game.hints}`}</Text>
        <Box
          flexDirection="column"
          alignSelf="center"
          alignItems="center"
          width={centeredWidth(boardWidth(k), e.props.bodyColumns)}
          backgroundColor={BOARD_COLOR}
          paddingX={GAP}
          paddingY={GAP}
          rowGap={GAP}
        >
          {BANDS.map(band => (
            <Box key={`band-${band}`} flexDirection="row" columnGap={GAP}>
              {BANDS.map(stack => (
                <Box key={`box-${band}-${stack}`} flexDirection="column" rowGap={LINE} backgroundColor={LINE_COLOR}>
                  {BANDS.map(line => {
                    const row = band * 3 + line
                    return (
                      <Box key={`row-${row}-${stack}`} flexDirection="row" columnGap={LINE}>
                        {BANDS.map(col => {
                          const cell = row * 9 + stack * 3 + col
                          const look = cellLook(game, cell, { clashes, room: width })
                          const value = game.cells[cell] ?? 0
                          // Large digits when the cell has room for them.
                          const art = value === 0 ? null : numberArt(value, { width, height: k })
                          return (
                            <Box key={`cell-${cell}`} width={width} height={k} backgroundColor={look.bg}
                              flexDirection="column" justifyContent="center" alignItems="center">
                              {(art ?? [look.text]).map(text => (
                                <Text bold={look.bold} color={look.fg} backgroundColor={look.bg}>{text}</Text>
                              ))}
                            </Box>
                          )
                        })}
                      </Box>
                    )
                  })}
                </Box>
              ))}
            </Box>
          ))}
        </Box>
        <Box flexDirection="column">
          <Text color={game.isComplete ? 'success' : clashes.size > 0 ? 'error' : undefined}
            dimColor={!game.isComplete && clashes.size === 0}>
            {game.isComplete ? 'Puzzle complete! Press n for a new puzzle.'
              : clashes.size > 0 ? `${clashes.size} conflicting cells in red.`
              : 'Arrows or w a s d move, 1 to 9 fill, 0 or Backspace erase, m notes, h hint, n new.'}
          </Text>
          <Text>{`Row ${Math.floor(game.selected / 9) + 1}, column ${game.selected % 9 + 1} · ${game.noteMode ? 'Notes' : 'Number'} mode · Notes: ${selectedNotes || 'none'}`}</Text>
        </Box>
        <Box flexDirection="column">
          <Box flexDirection="row" flexWrap="wrap">
            {DIGITS.map(digit => (
              <Button key={`digit-${digit}`} label={String(digit)} hotkey={String(digit)}
                onPress={() => enterNumber($, digit)} />
            ))}
            <Button key="erase" label="Erase (0)" hotkey="0" onPress={() => enterNumber($, 0)} />
          </Box>
          <Box flexDirection="row" flexWrap="wrap">
            {MOVES.map(move => (
              <Button key={move.key} label={move.label} hotkey={move.hotkey} autoFocus={move.key === 'up' ? true : undefined}
                onPress={() => moveCursor($, move.row, move.col)} />
            ))}
            <Button key="notes" label={game.noteMode ? 'Notes on (m)' : 'Notes off (m)'} hotkey="m"
              onPress={() => update($, gameAtom, toggleNotes)} />
            <Button key="hint" label="Hint (h)" hotkey="h" onPress={() => update($, gameAtom, revealHint)} />
            <Button key="new" label="New puzzle (n)" hotkey="n" onPress={() => startNewGame($)} />
          </Box>
        </Box>
      </Box>
    )
  })
}
