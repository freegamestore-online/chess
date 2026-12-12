import 'fake-indexeddb/auto'
import { StrictMode } from 'react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup, act } from '@testing-library/react'
import { PuzzleTab } from '../components/PuzzleTab.tsx'
import { clearHistory, listPuzzleAttempts } from '../services/history.ts'
import type { Puzzle } from '../types.ts'

// The first move is the opponent's; White then has two king moves to find.
const twoMoves: Puzzle = {
  id: 'two', fen: '4k3/p7/8/8/8/8/8/4K3 b - - 0 1', moves: 'a7a6 e1e2 a6a5 e2e3',
  rating: 1000, themes: ['pawnEndgame'],
}
// Has a pawn on a6 so that a stale a6a5 reply would be legal here.
const oneMove: Puzzle = {
  id: 'one', fen: '4k3/7p/p7/8/8/8/8/3K4 b - - 0 1', moves: 'h7h6 d1d2',
  rating: 2100, themes: ['pawnEndgame'],
}

const FILES = 'abcdefgh'
function tap(square: string) {
  // Board draws ranks 8 to 1, files a to h; each square's last <rect> is its click target.
  const index = (8 - Number(square[1])) * 8 + FILES.indexOf(square[0])
  const group = document.querySelectorAll('svg.chess-board > g')[index]
  fireEvent.click([...group.querySelectorAll('rect')].at(-1)!)
}
const play = (from: string, to: string) => { tap(from); tap(to) }
const fen = () => document.querySelector('[data-fen]')!.getAttribute('data-fen')!
const wait = (ms: number) => act(() => new Promise(r => setTimeout(r, ms)))
const playerToMove = () => screen.findByText('White to move', {}, { timeout: 3000 })
const setDifficulty = (value: string) =>
  fireEvent.change(screen.getByLabelText('Difficulty'), { target: { value } })

async function open(initialPuzzleId: string) {
  render(<StrictMode><PuzzleTab flipped={false} onFlip={() => {}} initialPuzzleId={initialPuzzleId} /></StrictMode>)
  await playerToMove()
}

beforeEach(async () => {
  vi.stubGlobal('fetch', async () => new Response(JSON.stringify([twoMoves, oneMove])))
  await clearHistory()
})

afterEach(() => {
  cleanup()
  localStorage.clear()
})

describe('puzzle attempts', () => {
  it('records nothing for a puzzle that was only viewed', async () => {
    await open('two')
    fireEvent.click(screen.getByRole('button', { name: 'Next Puzzle' }))
    await screen.findByText(/Puzzle #one/)
    expect(await listPuzzleAttempts()).toEqual([])
  })

  it('keeps one record from the first move to the solution', async () => {
    await open('two')
    play('e1', 'd1')
    await waitFor(async () => expect(await listPuzzleAttempts()).toMatchObject([
      { puzzleId: 'two', outcome: 'in-progress', endedAt: null, wrongMoves: ['e1d1'], hints: 0 },
    ]))
    const [first] = await listPuzzleAttempts()
    await waitFor(() => expect(fen()).toContain('/4K3 w'), { timeout: 2000 })

    fireEvent.click(screen.getByRole('button', { name: 'Hint' }))
    tap('e2') // the hint already selected e1
    await playerToMove()
    play('e2', 'e3')
    await screen.findByText('Solved! Rating 1000.')

    await waitFor(async () => expect(await listPuzzleAttempts()).toMatchObject([{
      id: first.id, startedAt: first.startedAt, rating: 1000, themes: ['pawnEndgame'],
      outcome: 'solved', endedAt: expect.any(Number), wrongMoves: ['e1d1'], hints: 1,
    }]))

    // Moving on does not turn a solved attempt into a skipped one
    fireEvent.click(screen.getByRole('button', { name: 'Next Puzzle' }))
    await playerToMove()
    expect(await listPuzzleAttempts()).toMatchObject([{ outcome: 'solved' }])
  })

  it('marks an attempt skipped when the player moves on', async () => {
    await open('two')
    fireEvent.click(screen.getByRole('button', { name: 'Hint' }))
    setDifficulty('expert')
    await screen.findByText(/Puzzle #one/)
    await waitFor(async () => expect(await listPuzzleAttempts()).toMatchObject([
      { puzzleId: 'two', outcome: 'skipped', endedAt: expect.any(Number), hints: 1 },
    ]))
  })
})

describe('changing puzzle while a board change is pending', () => {
  it.each([
    ['wrong-move undo', 'd1'],
    ['opponent reply', 'e2'],
  ])('drops the %s', async (_name, to) => {
    await open('two')
    play('e1', to)
    setDifficulty('expert')
    await screen.findByText(/Puzzle #one/)
    await wait(1000)
    expect(fen()).toBe('4k3/8/p6p/8/8/8/8/3K4 w - - 0 2')
    play('d1', 'd2')
    await screen.findByText('Solved! Rating 2100.')
  })
})

it('says so when no puzzle matches, and recovers', async () => {
  await open('two')
  setDifficulty('hard')
  await screen.findByText(/No puzzles match/)
  expect(screen.getByRole('button', { name: 'Next Puzzle' })).toBeDisabled()
  expect(screen.getByText('0 / 0')).toBeInTheDocument()
  setDifficulty('easy')
  await screen.findByText(/Puzzle #two/)
  await playerToMove()
})
