import { useEffect, useRef, type RefObject } from 'react'
import type { Chess } from 'chess.js'
import type { Difficulty, GameStatus, MoveAnalysis, PlayerColor } from '../types.ts'
import { saveGame, type GameRecord, type GameResult } from './history.ts'
import { findOpening } from './openings.ts'
import { persistPlayState, type CurrentGame } from './playPersistence.ts'

// A longer pause means the player walked away, not that they were thinking.
const MAX_PAUSE_MS = 5 * 60_000

export function gameResult(status: GameStatus, moveCount: number, playerColor: PlayerColor): GameResult {
  if (status === 'playing') return 'unfinished'
  if (status === 'resigned') return 'loss'  // the engine never resigns
  if (status !== 'checkmate') return 'draw'
  // Whoever moved last gave mate.
  return (moveCount % 2 === 1 ? 'w' : 'b') === playerColor ? 'win' : 'loss'
}

type Progress = CurrentGame & Pick<GameRecord, 'playerColor' | 'difficulty' | 'status' | 'moves' | 'analyses'>

// The record after a change on the board. Returns `prev` itself when there is nothing new to save.
export function nextRecord(prev: GameRecord | null, now: Progress, time: number, elapsedMs: number): GameRecord {
  const over = now.status !== 'playing'
  if (prev && over && prev.endedAt !== null) {
    // Only a late analysis can still change a finished game: picking another level is for the next one.
    return prev.analyses === now.analyses ? prev : { ...prev, analyses: now.analyses, updatedAt: time }
  }
  if (prev
    && prev.status === now.status
    && prev.moves.join() === now.moves.join()
    && prev.analyses === now.analyses
    && prev.difficulty === now.difficulty
    && prev.undos === now.undos
    && prev.hints === now.hints) return prev
  return {
    ...now,
    startedAt: prev?.startedAt ?? now.startedAt ?? time,
    updatedAt: time,
    endedAt: over ? time : null,
    result: gameResult(now.status, now.moves.length, now.playerColor),
    opening: findOpening(now.moves),
    playedMs: prev ? prev.playedMs + Math.min(elapsedMs, MAX_PAUSE_MS) : 0,
  }
}

interface RecorderState {
  chess: Chess
  fen: string
  analyses: Record<number, MoveAnalysis>
  gameStatus: GameStatus
  playerColor: PlayerColor
  difficulty: Difficulty
  game: CurrentGame
}

// Saves the game after every change, both as the resumable current game and in the history.
// Returns the latest history record.
export function useGameRecorder(
  { chess, fen, analyses, gameStatus, playerColor, difficulty, game }: RecorderState,
  initialRecord: GameRecord | null,
): RefObject<GameRecord | null> {
  const recordRef = useRef(initialRecord)
  const lastChangeRef = useRef<number | null>(null)

  useEffect(() => {
    const now = Date.now()
    const elapsed = now - (lastChangeRef.current ?? now)
    lastChangeRef.current = now

    const moves = chess.history()
    const prev = recordRef.current?.id === game.id ? recordRef.current : null
    // Until the player has moved there is no game to record. After taking back every
    // move, the record keeps the last ones until new ones replace them.
    const playerMoved = moves.length > (playerColor === 'w' ? 0 : 1)
    if (moves.length > 0 && (playerMoved || gameStatus !== 'playing')) {
      const next = nextRecord(prev, { ...game, playerColor, difficulty, status: gameStatus, moves, analyses }, now, elapsed)
      if (next !== prev) {
        recordRef.current = next
        saveGame(next)
      }
    }
    persistPlayState({ chess, analyses, gameStatus, playerColor, game, record: recordRef.current?.id === game.id ? recordRef.current : null })
  }, [chess, fen, analyses, gameStatus, playerColor, difficulty, game])

  return recordRef
}
