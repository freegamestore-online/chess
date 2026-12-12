import { Chess } from 'chess.js'
import { DIFFICULTY_LABELS } from '../types.ts'
import type { GameRecord } from './history.ts'

interface PgnHeaders {
  event?: string
  white?: string
  black?: string
  result?: string
  date?: number
}

// Serialize the current game as a PGN string with the given headers.
// chess.js's built-in pgn() already produces movetext; we prepend headers manually
// because chess.js's header() API is global+mutating which is awkward to reason about.
export function buildPgn(chess: Chess, headers: PgnHeaders = {}): string {
  const day = new Date(headers.date ?? Date.now())
  const date = [day.getFullYear(), day.getMonth() + 1, day.getDate()].map(n => String(n).padStart(2, '0')).join('.')
  const result = headers.result ?? '*'
  const fields: Array<[string, string]> = [
    ['Event', headers.event ?? 'Casual game'],
    ['Site', 'chess.freegamestore.online'],
    ['Date', date],
    ['White', headers.white ?? 'White'],
    ['Black', headers.black ?? 'Black'],
    ['Result', result],
  ]
  const headerLines = fields.map(([k, v]) => `[${k} "${v.replace(/"/g, "'")}"]`).join('\n')
  // chess.js writes its own placeholder headers and result. Replace both: it can't
  // know about a resignation.
  const movetext = chess.pgn()
    .replace(/^\[.*\]$/gm, '')
    .replace(/(\*|1-0|0-1|1\/2-1\/2)\s*$/, '')
    .trim()
  return `${headerLines}\n\n${movetext} ${result}\n`
}

// Imported records can hold moves that aren't legal; keep the part of the game that is.
export function replayMoves(moves: string[]): Chess {
  const chess = new Chess()
  try {
    for (const san of moves) chess.move(san)
  } catch { /* stop at the illegal move */ }
  return chess
}

export function gameRecordPgn(game: GameRecord): string {
  const level = DIFFICULTY_LABELS[game.difficulty]
  const engine = `Engine (${level})`
  const won = game.playerColor === 'w' ? '1-0' : '0-1'
  const lost = game.playerColor === 'w' ? '0-1' : '1-0'
  return buildPgn(replayMoves(game.moves), {
    event: `Chess vs ${level}`,
    white: game.playerColor === 'w' ? 'You' : engine,
    black: game.playerColor === 'b' ? 'You' : engine,
    result: { win: won, loss: lost, draw: '1/2-1/2', unfinished: '*' }[game.result],
    date: game.startedAt,
  })
}

// Try clipboard; fall back to a temporary textarea + execCommand. Resolves true on success.
export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    // fall through to fallback
  }
  try {
    const el = document.createElement('textarea')
    el.value = text
    el.style.position = 'fixed'
    el.style.opacity = '0'
    document.body.appendChild(el)
    el.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(el)
    return ok
  } catch {
    return false
  }
}
