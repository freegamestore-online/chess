import 'fake-indexeddb/auto'
import { describe, it, expect, beforeEach } from 'vitest'
import { clearAll, createBackup, parseBackup, restoreBackup } from '../services/backup.ts'
import { listGames, listPuzzleAttempts, saveGame, savePuzzleAttempt, type GameRecord, type PuzzleAttempt } from '../services/history.ts'
import { SAVE_KEY } from '../services/playPersistence.ts'
import { gameStats, puzzleStats } from '../services/stats.ts'
import { loadSettings, saveSettings } from '../services/settings.ts'
import type { MoveAnalysis } from '../types.ts'

const SOLVED_KEY = 'freechess-puzzles-solved'

const analysis = (loss: number): MoveAnalysis =>
  ({ move: 'e4', evaluation: -loss, bestMove: 'd4', bestEval: 0, category: 'good', explanation: 'x' })
const game = (patch: Partial<GameRecord> = {}): GameRecord => ({
  id: 'g1', startedAt: 1, updatedAt: 1, endedAt: 5, playerColor: 'w', difficulty: 2, status: 'checkmate', result: 'win',
  moves: ['e4'], analyses: { 0: analysis(100) }, opening: null, undos: 0, hints: 0, playedMs: 1000, ...patch,
})
const attempt = (patch: Partial<PuzzleAttempt> = {}): PuzzleAttempt => ({
  id: 'a1', puzzleId: 'p1', rating: 1000, themes: ['fork'], startedAt: 1, updatedAt: 1, endedAt: 2,
  outcome: 'solved', wrongMoves: [], hints: 0, ...patch,
})
const savedGame = (playerColor: 'w' | 'b') =>
  JSON.stringify({ pgn: '1. e4', analyses: {}, gameStatus: 'playing', playerColor, savedAt: 1 })

beforeEach(async () => {
  await clearAll()
  localStorage.clear()
})

describe('backup', () => {
  it('round-trips everything through export, clear and import', async () => {
    await saveGame(game())
    await savePuzzleAttempt(attempt())
    saveSettings({ ...loadSettings(), difficulty: 7 })
    localStorage.setItem(SOLVED_KEY, '{"p1":true}')
    localStorage.setItem(SAVE_KEY, savedGame('w'))
    localStorage.setItem('stores-theme', 'dark')

    const text = JSON.stringify(await createBackup())
    expect(text).not.toContain('stores-theme')

    await clearAll()
    expect(await listGames()).toEqual([])
    expect(localStorage.getItem(SOLVED_KEY)).toBeNull()
    expect(localStorage.getItem(SAVE_KEY)).not.toBeNull()
    localStorage.clear()

    await restoreBackup(parseBackup(text))
    await restoreBackup(parseBackup(text))
    expect(await listGames()).toEqual([game()])
    expect(await listPuzzleAttempts()).toEqual([attempt()])
    expect(loadSettings().difficulty).toBe(7)
    expect(localStorage.getItem(SOLVED_KEY)).toBe('{"p1":true}')
    expect(localStorage.getItem(SAVE_KEY)).toBe(savedGame('w'))
  })

  it('merges solved puzzles and keeps the game on the board resumable', async () => {
    saveSettings({ ...loadSettings(), playerColor: 'b' })
    localStorage.setItem(SOLVED_KEY, '{"p1":true}')
    localStorage.setItem(SAVE_KEY, savedGame('b'))
    const backup = await createBackup()
    localStorage.setItem(SOLVED_KEY, '{"p2":true}')
    localStorage.setItem(SAVE_KEY, savedGame('w'))

    await restoreBackup(backup)
    expect(JSON.parse(localStorage.getItem(SOLVED_KEY)!)).toEqual({ p1: true, p2: true })
    expect(JSON.parse(localStorage.getItem(SAVE_KEY)!).playerColor).toBe('w')
    expect(loadSettings().playerColor).toBe('w')
  })

  it('rejects files that are not a valid export', async () => {
    const good = await createBackup()
    const bad = (patch: object) => () => parseBackup(JSON.stringify({ ...good, ...patch }))
    expect(() => parseBackup('not json')).toThrow('not a chess history export')
    expect(() => parseBackup('{"games":[]}')).toThrow('not a chess history export')
    expect(bad({ version: 2 })).toThrow('different version')
    expect(bad({ history: { games: [game(), { id: 'x' }], puzzleAttempts: [] } })).toThrow('damaged (games)')
    expect(bad({ history: { games: [game({ analyses: { 0: {} as MoveAnalysis } })], puzzleAttempts: [] } })).toThrow('damaged (games)')
    expect(bad({ history: { games: [], puzzleAttempts: [{ ...attempt(), themes: 'fork' }] } })).toThrow('damaged (puzzles)')
    expect(bad({ storage: { session: 'x' } })).toThrow('damaged (settings)')
    expect(bad({ storage: { 'freechess-settings': '{"playerColor":"x"}' } })).toThrow('damaged')
  })
})

describe('stats', () => {
  it('leaves unfinished games out of results and accuracy', () => {
    const stats = gameStats([
      game(),
      game({ id: 'g2', result: 'loss', difficulty: 5, analyses: { 0: analysis(300) } }),
      game({ id: 'g3', result: 'unfinished', analyses: { 0: analysis(1000) } }),
    ])
    expect(stats).toEqual({
      finished: 2,
      unfinished: 1,
      total: { win: 1, draw: 0, loss: 1 },
      byLevel: [
        { difficulty: 2, score: { win: 1, draw: 0, loss: 0 } },
        { difficulty: 5, score: { win: 0, draw: 0, loss: 1 } },
      ],
      accuracy: 80,
      playedMs: 3000,
    })
    expect(gameStats([]).accuracy).toBeNull()
  })

  it('groups puzzle attempts by rating band and theme', () => {
    const stats = puzzleStats([
      attempt(),
      attempt({ id: 'a2', wrongMoves: ['e2e4'], themes: ['fork', 'mateIn2'], rating: 1600 }),
      attempt({ id: 'a3', outcome: 'skipped' }),
      attempt({ id: 'a4', hints: 1 }),
      attempt({ id: 'a5', outcome: 'in-progress' }),
    ])
    expect(stats.attempts).toBe(4)
    expect(stats.firstTryRate).toBe(25)
    expect(stats.byRating).toEqual([
      { label: 'Easy (under 1200)', attempts: 3, solved: 2 },
      { label: 'Hard (1600-1999)', attempts: 1, solved: 1 },
    ])
    expect(stats.byTheme).toEqual([
      { label: 'Fork', attempts: 4, solved: 3 },
      { label: 'Mate in 2', attempts: 1, solved: 1 },
    ])
  })
})
