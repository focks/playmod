import type { EngineInterface } from 'claude-code'

import type { Cells, Direction, Hint } from '../../types'
import {
  boardText,
  cellsKey,
  emptyIndices,
  legalMoves,
  searchBestMove,
  slide,
} from './game'

const HINT_MODEL = 'sonnet'
const HINT_TIMEOUT_MS = 45_000
const HINT_MAX_TOKENS = 600
const REASON_MAX_CHARS = 240

const SYSTEM = [
  'You are an expert 2048 player advising on the next move.',
  'Good 2048 strategy: keep the largest tile anchored in one corner,',
  'keep the row or column holding it full and ordered, avoid the move that',
  'pulls the big tile out of its corner, keep empty cells, and set up chains',
  'of merges. Judge the position, not only the points of the next move.',
].join(' ')

const describeOutcomes = (cells: Cells, moves: readonly Direction[]): string =>
  moves
    .map(dir => {
      const result = slide(cells, dir)
      return [
        `Move ${dir}: scores +${result.gained}, leaves ${emptyIndices(result.cells).length} empty cells before the new tile:`,
        boardText(result.cells),
      ].join('\n')
    })
    .join('\n\n')

export const hintPrompt = (cells: Cells, moves: readonly Direction[]): string =>
  [
    'Current 2048 board (row by row, "." is empty):',
    boardText(cells),
    '',
    `Legal moves: ${moves.join(', ')}.`,
    'What each legal move does (a random 2 or 4 then appears on an empty cell):',
    '',
    describeOutcomes(cells, moves),
    '',
    'Pick the single best move. Answer only with JSON:',
    '{"move": "<one of the legal moves>", "reason": "<one short sentence>"}',
  ].join('\n')

type ParsedHint = { move: Direction; reason: string }

/** Reads the model's JSON answer; null unless it names a legal move. */
export const parseHint = (
  text: string,
  moves: readonly Direction[],
): ParsedHint | null => {
  const json = text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)
  try {
    const value: unknown = JSON.parse(json)
    if (typeof value !== 'object' || value === null) {
      return null
    }
    const { move, reason } = value as { move?: unknown; reason?: unknown }
    const legal = moves.find(dir => dir === move)
    if (legal === undefined) {
      return null
    }
    const why = typeof reason === 'string' ? reason.trim() : ''
    return { move: legal, reason: why.slice(0, REASON_MAX_CHARS) }
  } catch {
    return null
  }
}

const localHint = (cells: Cells, why: string): Hint => {
  const move = searchBestMove(cells)
  return move === null
    ? { status: 'error', forCells: cellsKey(cells), message: 'No moves left.' }
    : { status: 'ready', forCells: cellsKey(cells), move, reason: why, source: 'local' }
}

/**
 * Asks Claude for the best move on this board. Falls back to the local
 * expectimax search when Claude does not answer with a legal move, and says so.
 */
export async function askForHint(
  $: Pick<EngineInterface, 'model'>,
  cells: Cells,
): Promise<Hint> {
  const moves = legalMoves(cells)
  const forCells = cellsKey(cells)
  if (moves.length === 0) {
    return { status: 'error', forCells, message: 'No moves left.' }
  }

  const result = await $.model.complete({
    model: HINT_MODEL,
    system: SYSTEM,
    prompt: hintPrompt(cells, moves),
    maxTokens: HINT_MAX_TOKENS,
    timeoutMs: HINT_TIMEOUT_MS,
    schema: {
      type: 'object',
      properties: {
        move: { type: 'string', enum: [...moves] },
        reason: { type: 'string' },
      },
      required: ['move', 'reason'],
      additionalProperties: false,
    },
  })

  if (!result.isAnswered) {
    return localHint(cells, `Claude could not answer (${result.reason}); local search picked this.`)
  }
  const parsed = parseHint(result.text, moves)
  if (parsed === null) {
    return localHint(cells, 'Claude named no legal move; local search picked this.')
  }
  return { status: 'ready', forCells, move: parsed.move, reason: parsed.reason, source: 'claude' }
}
