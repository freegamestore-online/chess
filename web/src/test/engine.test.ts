import { describe, it, expect, vi } from 'vitest'
import { Chess } from 'chess.js'
import { analyzePlayerMove, computeAccuracy } from '../services/analysis.ts'
import { evaluatePosition, evaluatePositionSF, findBestMove } from '../services/engine.ts'
import { stockfish } from '../services/stockfish.ts'
import type { MoveAnalysis } from '../types.ts'

const position = (fen: string) => evaluatePosition(new Chess(fen))

describe('evaluatePosition', () => {
  it('values advanced pawns, for both sides', () => {
    expect(position('4k3/4P3/8/8/8/8/8/4K3 w - - 0 1')).toBeGreaterThan(position('4k3/8/8/8/8/8/4P3/4K3 w - - 0 1'))
    expect(position('4k3/8/8/8/8/8/4p3/4K3 w - - 0 1')).toBeLessThan(position('4k3/4p3/8/8/8/8/8/4K3 w - - 0 1'))
  })

  it('prefers a castled king while the queens and minor pieces are on', () => {
    const castled = position('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQ1RK1 w kq - 0 1')
    const wandering = position('rnbqkbnr/pppppppp/8/8/4K3/8/PPPPPPPP/RNBQ1R2 w kq - 0 1')
    expect(castled).toBeGreaterThan(wandering)
  })
})

it('the built-in engine takes the quickest mate', () => {
  // Ra8# is mate at once; other rook moves only mate later.
  const chess = new Chess('6k1/8/6K1/8/8/8/1R6/R7 w - - 0 1')
  chess.move(findBestMove(chess, 4)!)
  expect(chess.isCheckmate()).toBe(true)
})

it('does not ask Stockfish about a finished game', async () => {
  const search = vi.spyOn(stockfish, 'evaluate')
  const mated = new Chess('rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3')
  const stalemate = new Chess('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')
  expect(await evaluatePositionSF(mated)).toBe(-99999)
  expect(await evaluatePositionSF(stalemate)).toBe(0)
  expect(search).not.toHaveBeenCalled()
})

describe('move analysis on levels 1-2', () => {
  it('flags a move that hangs the queen', async () => {
    const chess = new Chess('rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2')
    const { category } = await analyzePlayerMove(chess, 'Qg4', 'w', 2)
    expect(category).toBe('blunder') // the bishop on c8 takes it
  })

  it('does not call a queen trade a brilliant sacrifice', async () => {
    // White is a rook up; Qxd8+ is recaptured by the rook.
    const chess = new Chess('r2q2k1/5ppp/8/8/8/8/5PPP/1RRQ2K1 w - - 0 1')
    const { category } = await analyzePlayerMove(chess, 'Qxd8+', 'w', 2)
    expect(category).not.toBe('brilliant')
  })
})

it('mentions a missed mate without calling a winning move a blunder', async () => {
  const chess = new Chess('6k1/5ppp/8/8/8/8/1Q3PPP/R5K1 w - - 0 1')
  const { category, explanation } = await analyzePlayerMove(chess, 'h3', 'w', 2)
  expect(category).toBe('inaccuracy')
  expect(explanation).toMatch(/forces checkmate/)
})

describe('accuracy', () => {
  const analysis = (evaluation: number, bestEval: number): MoveAnalysis =>
    ({ move: '', bestMove: null, category: 'good', explanation: '', evaluation, bestEval })

  it('is not ruined by missing a mate in a position that stays won', () => {
    expect(computeAccuracy({ 0: analysis(0, 0), 2: analysis(1500, 99997) }, 'w')).toBe(100)
    expect(computeAccuracy({ 1: analysis(-1500, -99997) }, 'b')).toBe(100)
  })

  it('still counts throwing the game away', () => {
    expect(computeAccuracy({ 0: analysis(-99997, 0) }, 'w')).toBe(0)
  })
})
