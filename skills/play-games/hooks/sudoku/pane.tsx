import { atom, read, update } from 'claude-code'
import type { EngineInterface, On } from 'claude-code'
import type { Sudoku } from '../../types'
import { cryptoRandom } from '../shared/random'
import { conflicts, enterDigit, moveSelection, newSudoku, noteDigits, revealHint, selectCell, toggleNotes } from './game'

const PANE = 'play-sudoku'
const EMPTY: Sudoku = {
  givens: [], cells: [], solution: [], notes: [], selected: 0,
  noteMode: false, hints: 0, isComplete: false,
}
const gameAtom = atom({ plugin: 'play', key: 'sudoku' } as const, EMPTY, { shape: 'sudoku-1' })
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

export async function startSudoku($: EngineInterface): Promise<void> {
  await $.command.register({ name: 'sudoku', description: 'Play Sudoku in a pane with pencil notes and local hints' })
}

export async function openSudoku($: EngineInterface): Promise<{ text: string }> {
  if ((await read($, gameAtom)).cells.length === 0) await startNewGame($)
  const { isPlaced } = await $.ui.open({ id: PANE, title: 'Sudoku', focus: true })
  return { text: isPlaced
    ? 'Sudoku is open: click a cell or use w a s d, 1–9 to fill, 0 to erase, m for notes, h for a local hint, n for a new puzzle.'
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
    return (
      <Box flexDirection="column" gap={1}>
        <Text bold>Sudoku · {filled}/81 filled · Hints {game.hints}</Text>
        <Box flexDirection="column" alignSelf="flex-start">
          {Array.from({ length: 3 }, (_, band) => (
            <Box key={`band-${band}`} flexDirection="column" marginBottom={band < 2 ? 1 : 0}>
              {Array.from({ length: 3 }, (_, line) => {
                const row = band * 3 + line
                return (
                  <Box key={`row-${row}`} flexDirection="row" gap={1}>
                    {Array.from({ length: 3 }, (_, stack) => (
                      <Box key={`stack-${stack}`} flexDirection="row">
                        {Array.from({ length: 3 }, (_, col) => {
                          const cell = row * 9 + stack * 3 + col
                          const value = game.cells[cell] ?? 0
                          const mark = value === 0 ? (game.notes[cell] ? '·' : ' ') : String(value)
                          const label = clashes.has(cell) ? `!${mark}!`
                            : game.givens[cell] ? ` ${mark} ` : `(${mark})`
                          return (
                            <Button key={`cell-${cell}`} label={label}
                              variant={game.selected === cell ? 'primary' : undefined}
                              onPress={() => update($, gameAtom, g => selectCell(g, cell))} />
                          )
                        })}
                      </Box>
                    ))}
                  </Box>
                )
              })}
            </Box>
          ))}
        </Box>
        <Text color={game.isComplete ? 'success' : clashes.size > 0 ? 'error' : undefined}>
          {game.isComplete ? 'Puzzle complete! Press n for a new puzzle.'
            : clashes.size > 0 ? `${clashes.size} conflicting cells marked with !.`
            : 'Given digits are fixed; your entries appear in parentheses.'}
        </Text>
        <Text>Row {Math.floor(game.selected / 9) + 1}, column {game.selected % 9 + 1} · {game.noteMode ? 'Notes' : 'Number'} mode · Notes: {selectedNotes || 'none'}</Text>
        <Box flexDirection="row" flexWrap="wrap">
          {DIGITS.map(digit => (
            <Button key={`digit-${digit}`} label={String(digit)} hotkey={String(digit)}
              onPress={() => update($, gameAtom, g => enterDigit(g, digit))} />
          ))}
          <Button key="erase" label="Erase (0)" hotkey="0" onPress={() => update($, gameAtom, g => enterDigit(g, 0))} />
        </Box>
        <Box flexDirection="row" gap={1} flexWrap="wrap">
          {MOVES.map(move => (
            <Button key={move.key} label={move.label} hotkey={move.hotkey} autoFocus={move.key === 'up' ? true : undefined}
              onPress={() => update($, gameAtom, g => moveSelection(g, move.row, move.col))} />
          ))}
        </Box>
        <Box flexDirection="row" gap={1} flexWrap="wrap">
          <Button key="notes" label={game.noteMode ? 'Notes on (m)' : 'Notes off (m)'} hotkey="m"
            onPress={() => update($, gameAtom, toggleNotes)} />
          <Button key="hint" label="Hint (h)" hotkey="h" onPress={() => update($, gameAtom, revealHint)} />
          <Button key="new" label="New puzzle (n)" hotkey="n" onPress={() => startNewGame($)} />
        </Box>
      </Box>
    )
  })
}
