import 'fake-indexeddb/auto'
import { describe, it, expect, beforeEach, vi } from 'vitest'
import {
  clearHistory, importHistory, listGames, listPuzzleAttempts, saveGame, savePuzzleAttempt,
  type GameRecord, type PuzzleAttempt,
} from '../services/history.ts'

const game = (patch: Partial<GameRecord> = {}): GameRecord => ({
  id: 'g1', startedAt: 1, updatedAt: 1, endedAt: null, playerColor: 'w', difficulty: 2,
  status: 'playing', result: 'unfinished', moves: ['e4'], analyses: {}, opening: null,
  undos: 0, hints: 0, playedMs: 0, ...patch,
})
const attempt = (patch: Partial<PuzzleAttempt> = {}): PuzzleAttempt => ({
  id: 'a1', puzzleId: 'p1', rating: 1000, themes: ['fork'], startedAt: 1, updatedAt: 1,
  endedAt: null, outcome: 'in-progress', wrongMoves: [], hints: 0, ...patch,
})

describe('history', () => {
  beforeEach(clearHistory)

  it('updates a record in place and lists newest first', async () => {
    await saveGame(game())
    await saveGame(game({ id: 'g2', startedAt: 2 }))
    await saveGame(game({ moves: ['e4', 'e5'], updatedAt: 5 }))
    const games = await listGames()
    expect(games.map(g => g.id)).toEqual(['g2', 'g1'])
    expect(games[1].moves).toEqual(['e4', 'e5'])
  })

  it('imports without duplicates, keeping the most recently updated copy', async () => {
    await saveGame(game({ updatedAt: 10, hints: 3 }))
    await savePuzzleAttempt(attempt())
    await importHistory({
      games: [game({ updatedAt: 5 }), game({ id: 'g2' })],
      puzzleAttempts: [attempt({ updatedAt: 9, outcome: 'solved' })],
    })
    const games = await listGames()
    expect(games).toHaveLength(2)
    expect(games.find(g => g.id === 'g1')?.hints).toBe(3)
    expect((await listPuzzleAttempts()).map(a => a.outcome)).toEqual(['solved'])
  })

  it('does not throw when storage is unavailable', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const open = vi.spyOn(indexedDB, 'open').mockImplementation(() => { throw new Error('blocked') })
    await expect(saveGame(game())).resolves.toBeUndefined()
    expect(warn).toHaveBeenCalled()
    open.mockRestore()
    warn.mockRestore()
  })
})
