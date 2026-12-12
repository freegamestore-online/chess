import { Chess, type Square } from 'chess.js'
import type { MoveAnalysis, GameStatus } from '../types.ts'
import type { GameRecord } from './history.ts'

export const SAVE_KEY = 'chess.singleplayer.game'

// What identifies the game on the board, before and after it has a history record.
export interface CurrentGame {
  id: string
  startedAt: number | null  // null until the first recorded move
  undos: number
  hints: number
}

export const newGame = (): CurrentGame => ({ id: crypto.randomUUID(), startedAt: null, undos: 0, hints: 0 })

export interface SavedGame {
  pgn: string
  analyses: Record<number, MoveAnalysis>
  gameStatus: GameStatus
  playerColor: 'w' | 'b'
  savedAt: number
  // Missing in saves made before games were recorded in the history.
  game?: CurrentGame
  // The history record as last written, without its moves and analyses (they are above).
  record?: GameRecord | null
}

export interface InitialPlayState {
  chess: Chess
  fen: string
  lastMove: { from: Square; to: Square } | null
  analyses: Record<number, MoveAnalysis>
  gameStatus: GameStatus
  game: CurrentGame
  record: GameRecord | null
}

export function loadSavedGame(): SavedGame | null {
  try {
    const raw = typeof localStorage === 'undefined' ? null : localStorage.getItem(SAVE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as SavedGame
    if (typeof parsed.pgn !== 'string') return null
    if (parsed.playerColor !== 'w' && parsed.playerColor !== 'b') return null
    return parsed
  } catch {
    return null
  }
}

// Reconstruct a chess game from a saved PGN. Returns a fresh game if the save is missing,
// for a different color, empty, or corrupt — restoration must never block starting a new game.
export function computeInitialPlayState(playerColor: 'w' | 'b'): InitialPlayState {
  const c = new Chess()
  const saved = loadSavedGame()
  if (saved && saved.playerColor === playerColor && saved.pgn.trim().length > 0) {
    try {
      c.loadPgn(saved.pgn)
      const moves = c.history({ verbose: true })
      const last = moves[moves.length - 1]
      const analyses = saved.analyses ?? {}
      return {
        chess: c,
        fen: c.fen(),
        lastMove: last ? { from: last.from as Square, to: last.to as Square } : null,
        analyses,
        gameStatus: saved.gameStatus ?? 'playing',
        game: saved.game ?? { ...newGame(), startedAt: saved.savedAt },
        record: saved.record ? { ...saved.record, moves: c.history(), analyses } : null,
      }
    } catch {
      // Corrupt PGN — fall through to a fresh game
    }
  }
  return { chess: c, fen: c.fen(), lastMove: null, analyses: {}, gameStatus: 'playing', game: newGame(), record: null }
}

export function persistPlayState(args: {
  chess: Chess
  analyses: Record<number, MoveAnalysis>
  gameStatus: GameStatus
  playerColor: 'w' | 'b'
  game: CurrentGame
  record: GameRecord | null
}): void {
  try {
    if (args.chess.history().length === 0 && args.gameStatus === 'playing') {
      localStorage.removeItem(SAVE_KEY)
      return
    }
    const payload: SavedGame = {
      pgn: args.chess.pgn(),
      analyses: args.analyses,
      gameStatus: args.gameStatus,
      playerColor: args.playerColor,
      savedAt: Date.now(),
      game: args.game,
      record: args.record && { ...args.record, moves: [], analyses: {} },
    }
    localStorage.setItem(SAVE_KEY, JSON.stringify(payload))
  } catch {
    // Quota exceeded or storage unavailable — non-fatal
  }
}
