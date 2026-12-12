import 'fake-indexeddb/auto'
import { StrictMode, useState } from 'react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup, act } from '@testing-library/react'
import type { Chess } from 'chess.js'
import { PlayTab } from '../components/PlayTab.tsx'
import { clearHistory, listGames } from '../services/history.ts'
import { gameResult } from '../services/gameRecorder.ts'
import { SAVE_KEY } from '../services/playPersistence.ts'
import { loadSettings, type Settings } from '../services/settings.ts'
import type { MoveAnalysis } from '../types.ts'

// Analyses resolve when the test says so; the engine plays its first legal move.
const pending = vi.hoisted(() => [] as ((a: MoveAnalysis) => void)[])
vi.mock('../services/analysis.ts', async (importOriginal) => ({
  ...await importOriginal<typeof import('../services/analysis.ts')>(),
  analyzePlayerMove: () => new Promise<MoveAnalysis>(resolve => { pending.push(resolve) }),
}))
vi.mock('../services/engine.ts', async (importOriginal) => ({
  ...await importOriginal<typeof import('../services/engine.ts')>(),
  findBestMove: (chess: Chess) => chess.moves({ verbose: true })[0],
}))
vi.mock('../components/Board.tsx', () => ({
  Board: ({ onMove }: { onMove: (from: string, to: string) => boolean }) => (
    <>
      <button onClick={() => onMove('e2', 'e4')}>e4</button>
      <button onClick={() => onMove('d2', 'd4')}>d4</button>
      <button onClick={() => onMove('e7', 'e5')}>e5</button>
    </>
  ),
}))

const analysis: MoveAnalysis = { move: 'e4', evaluation: 10, bestMove: null, bestEval: 10, category: 'good', explanation: 'ok' }

function Game() {
  const [settings, setSettings] = useState<Settings>({ ...loadSettings(), difficulty: 1, playerColor: 'w', showCoaching: true })
  return <PlayTab settings={settings} updateSettings={patch => setSettings(s => ({ ...s, ...patch }))} />
}
const open = () => render(<StrictMode><Game /></StrictMode>)
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
const movesOnBoard = (n: number) =>
  waitFor(async () => expect((await listGames())[0]?.moves).toHaveLength(n), { timeout: 3000 })

beforeEach(async () => {
  await clearHistory()
  pending.length = 0
})
afterEach(() => {
  cleanup()
  localStorage.clear()
})

describe('game recording', () => {
  it('keeps one record from first move through reload, undo, resignation and undoing that', async () => {
    open()
    click('e4')
    await movesOnBoard(2)
    const [{ id, startedAt }] = await listGames()

    cleanup()
    open()
    click('d4')
    await movesOnBoard(4)
    click('Undo')
    await movesOnBoard(2)
    click('Resign')
    click('End game')
    await waitFor(async () => expect((await listGames())[0].endedAt).not.toBeNull())

    let games = await listGames()
    expect(games).toHaveLength(1)
    expect(games[0]).toMatchObject({ id, startedAt, undos: 1, status: 'resigned', result: 'loss', playerColor: 'w', difficulty: 1 })
    expect(screen.getByText('You Resigned')).toBeInTheDocument()

    // The level picked for the next game must not change the finished one.
    fireEvent.change(screen.getByLabelText('Difficulty'), { target: { value: '2' } })
    click('New Game')
    click('e4')
    await waitFor(async () => expect(await listGames()).toHaveLength(2))
    games = await listGames()
    expect(games.map(g => [g.difficulty, g.result])).toEqual([[2, 'unfinished'], [1, 'loss']])
  })

  it('returns a finished game to playing when it is undone', async () => {
    open()
    click('e4')
    await movesOnBoard(2)
    click('d4')
    await movesOnBoard(4)
    click('Resign')
    click('End game')
    await waitFor(async () => expect((await listGames())[0].result).toBe('loss'))
    click('Undo')
    await movesOnBoard(2)
    expect(await listGames()).toMatchObject([{ status: 'playing', result: 'unfinished', endedAt: null, undos: 1 }])
  })

  it('leaves the old game intact when the colour is switched', async () => {
    open()
    click('e4')
    await movesOnBoard(2)
    click('Black')
    click('End game')
    // The engine opens. Until the player answers there is nothing to record.
    await waitFor(() => expect(JSON.parse(localStorage.getItem(SAVE_KEY)!).playerColor).toBe('b'), { timeout: 3000 })
    expect(await listGames()).toHaveLength(1)
    click('e5')
    await waitFor(async () => expect(await listGames()).toHaveLength(2))
    const [black, white] = await listGames()
    expect(white).toMatchObject({ playerColor: 'w', result: 'unfinished', endedAt: null })
    expect(white.moves).toHaveLength(2)
    expect(black.playerColor).toBe('b')
    expect(black.moves[1]).toBe('e5')
  })

  it('records an analysis, but drops one whose game or move is gone', async () => {
    open()
    click('e4')
    await movesOnBoard(2)
    await act(async () => pending[0](analysis))
    await waitFor(async () => expect((await listGames())[0].analyses[0]).toEqual(analysis))

    click('New Game')
    click('End game')
    click('e4')
    await waitFor(async () => expect(await listGames()).toHaveLength(2))
    click('New Game')
    click('End game')
    click('e4')
    await waitFor(async () => expect(await listGames()).toHaveLength(3))
    await act(async () => pending[1](analysis))
    expect((await listGames()).map(g => Object.keys(g.analyses).length)).toEqual([0, 0, 1])
    expect(JSON.parse(localStorage.getItem(SAVE_KEY)!).analyses).toEqual({})
  })

  it('does not bring back a deleted game when the board is opened again', async () => {
    open()
    click('e4')
    await movesOnBoard(2)
    cleanup()
    await clearHistory()
    open()
    await new Promise(r => setTimeout(r, 50))
    expect(await listGames()).toEqual([])
  })

  it('resumes and records a game saved before the history existed', async () => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ pgn: '1. e4 e5', analyses: { 0: analysis }, gameStatus: 'playing', playerColor: 'w', savedAt: 1234 }))
    open()
    await movesOnBoard(2)
    click('d4')
    await movesOnBoard(4)
    const games = await listGames()
    expect(games).toHaveLength(1)
    expect(games[0]).toMatchObject({ startedAt: 1234, analyses: { 0: analysis }, opening: "Open Game (King's Pawn)" })
  })
})

describe('gameResult', () => {
  it('names the winner of a mate by who moved last, and resigning always loses', () => {
    expect(gameResult('checkmate', 7, 'w')).toBe('win')
    expect(gameResult('checkmate', 4, 'w')).toBe('loss')
    expect(gameResult('checkmate', 4, 'b')).toBe('win')
    expect(gameResult('resigned', 1, 'w')).toBe('loss')
    expect(gameResult('resigned', 2, 'w')).toBe('loss')
    expect(gameResult('stalemate', 9, 'w')).toBe('draw')
    expect(gameResult('playing', 9, 'w')).toBe('unfinished')
  })
})
