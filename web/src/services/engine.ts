import { Chess, type Move } from 'chess.js'
import type { Difficulty } from '../types.ts'
import { MATE, stockfish } from './stockfish.ts'

// Stockfish skill/depth per difficulty. Levels 1-2 use minimax instead.
const SF_CONFIG: Record<Exclude<Difficulty, 1 | 2>, { skill: number; depth: number }> = {
  3: { skill: 0, depth: 4 },
  4: { skill: 2, depth: 6 },
  5: { skill: 5, depth: 8 },
  6: { skill: 8, depth: 10 },
  7: { skill: 12, depth: 12 },
  8: { skill: 15, depth: 13 },
  9: { skill: 18, depth: 14 },
  10: { skill: 20, depth: 16 },
}

type StockfishLevel = keyof typeof SF_CONFIG

// Level 3+ plays with Stockfish, if `await stockfish.init()` says it is available.
export function isStockfishLevel(difficulty: Difficulty): difficulty is StockfishLevel {
  return difficulty >= 3
}

// Piece values in centipawns
const PIECE_VALUE: Record<string, number> = {
  p: 100, n: 320, b: 330, r: 500, q: 900, k: 20000,
}

// Piece-square tables (from white's perspective, index 0 = a8)
const PST: Record<string, number[]> = {
  p: [
     0,  0,  0,  0,  0,  0,  0,  0,
    50, 50, 50, 50, 50, 50, 50, 50,
    10, 10, 20, 30, 30, 20, 10, 10,
     5,  5, 10, 25, 25, 10,  5,  5,
     0,  0,  0, 20, 20,  0,  0,  0,
     5, -5,-10,  0,  0,-10, -5,  5,
     5, 10, 10,-20,-20, 10, 10,  5,
     0,  0,  0,  0,  0,  0,  0,  0,
  ],
  n: [
   -50,-40,-30,-30,-30,-30,-40,-50,
   -40,-20,  0,  0,  0,  0,-20,-40,
   -30,  0, 10, 15, 15, 10,  0,-30,
   -30,  5, 15, 20, 20, 15,  5,-30,
   -30,  0, 15, 20, 20, 15,  0,-30,
   -30,  5, 10, 15, 15, 10,  5,-30,
   -40,-20,  0,  5,  5,  0,-20,-40,
   -50,-40,-30,-30,-30,-30,-40,-50,
  ],
  b: [
   -20,-10,-10,-10,-10,-10,-10,-20,
   -10,  0,  0,  0,  0,  0,  0,-10,
   -10,  0, 10, 10, 10, 10,  0,-10,
   -10,  5,  5, 10, 10,  5,  5,-10,
   -10,  0, 10, 10, 10, 10,  0,-10,
   -10, 10, 10, 10, 10, 10, 10,-10,
   -10,  5,  0,  0,  0,  0,  5,-10,
   -20,-10,-10,-10,-10,-10,-10,-20,
  ],
  r: [
    0,  0,  0,  0,  0,  0,  0,  0,
    5, 10, 10, 10, 10, 10, 10,  5,
   -5,  0,  0,  0,  0,  0,  0, -5,
   -5,  0,  0,  0,  0,  0,  0, -5,
   -5,  0,  0,  0,  0,  0,  0, -5,
   -5,  0,  0,  0,  0,  0,  0, -5,
   -5,  0,  0,  0,  0,  0,  0, -5,
    0,  0,  0,  5,  5,  0,  0,  0,
  ],
  q: [
   -20,-10,-10, -5, -5,-10,-10,-20,
   -10,  0,  0,  0,  0,  0,  0,-10,
   -10,  0,  5,  5,  5,  5,  0,-10,
    -5,  0,  5,  5,  5,  5,  0, -5,
     0,  0,  5,  5,  5,  5,  0, -5,
   -10,  5,  5,  5,  5,  5,  0,-10,
   -10,  0,  5,  0,  0,  0,  0,-10,
   -20,-10,-10, -5, -5,-10,-10,-20,
  ],
  k: [
   -30,-40,-40,-50,-50,-40,-40,-30,
   -30,-40,-40,-50,-50,-40,-40,-30,
   -30,-40,-40,-50,-50,-40,-40,-30,
   -30,-40,-40,-50,-50,-40,-40,-30,
   -20,-30,-30,-40,-40,-30,-30,-20,
   -10,-20,-20,-20,-20,-20,-20,-10,
    20, 20,  0,  0,  0,  0, 20, 20,
    20, 30, 10,  0,  0, 10, 30, 20,
  ],
}

// King endgame table (encourage centralization)
const PST_KING_ENDGAME = [
  -50,-40,-30,-20,-20,-30,-40,-50,
  -30,-20,-10,  0,  0,-10,-20,-30,
  -30,-10, 20, 30, 30, 20,-10,-30,
  -30,-10, 30, 40, 40, 30,-10,-30,
  -30,-10, 30, 40, 40, 30,-10,-30,
  -30,-10, 20, 30, 30, 20,-10,-30,
  -30,-30,  0,  0,  0,  0,-30,-30,
  -50,-30,-30,-30,-30,-30,-30,-50,
]

function isEndgame(chess: Chess): boolean {
  const board = chess.board()
  let queens = 0
  let minors = 0
  for (const row of board) {
    for (const sq of row) {
      if (!sq) continue
      if (sq.type === 'q') queens++
      if (sq.type === 'n' || sq.type === 'b') minors++
    }
  }
  return queens === 0 || (queens <= 2 && minors <= 2)
}

// Whether an evaluation stands for a forced mate, by either engine.
export const isMateScore = (score: number) => Math.abs(score) > MATE - 1000

// Static evaluation in centipawns, from white's perspective.
export function evaluatePosition(chess: Chess): number {
  if (chess.isCheckmate()) {
    return chess.turn() === 'w' ? -MATE : MATE
  }
  if (chess.isDraw()) return 0

  let score = 0
  const endgame = isEndgame(chess)
  const board = chess.board()

  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const piece = board[row][col]
      if (!piece) continue

      // Both the board and the tables start at a8; black reads the tables upside down.
      const idx = (piece.color === 'w' ? row : 7 - row) * 8 + col
      const table = piece.type === 'k' && endgame ? PST_KING_ENDGAME : PST[piece.type]
      const pieceScore = PIECE_VALUE[piece.type] + table[idx]
      score += piece.color === 'w' ? pieceScore : -pieceScore
    }
  }

  return score
}

function orderMoves(moves: Move[]): Move[] {
  return [...moves].sort((a, b) => {
    let scoreA = 0
    let scoreB = 0

    // Captures first (MVV-LVA ordering)
    if (a.captured) scoreA += 10 * PIECE_VALUE[a.captured] - PIECE_VALUE[a.piece]
    if (b.captured) scoreB += 10 * PIECE_VALUE[b.captured] - PIECE_VALUE[b.piece]

    // Promotions
    if (a.promotion) scoreA += PIECE_VALUE[a.promotion]
    if (b.promotion) scoreB += PIECE_VALUE[b.promotion]

    // Checks
    if (a.san.includes('+')) scoreA += 50
    if (b.san.includes('+')) scoreB += 50

    return scoreB - scoreA
  })
}

function alphaBeta(chess: Chess, depth: number, alpha: number, beta: number, maximizing: boolean): number {
  if (depth === 0 || chess.isGameOver()) {
    const score = evaluatePosition(chess)
    // The more depth is left, the sooner the mate: prefer it.
    return isMateScore(score) ? score + Math.sign(score) * depth : score
  }

  const moves = orderMoves(chess.moves({ verbose: true }))

  if (maximizing) {
    let maxEval = -Infinity
    for (const move of moves) {
      chess.move(move)
      const ev = alphaBeta(chess, depth - 1, alpha, beta, false)
      chess.undo()
      maxEval = Math.max(maxEval, ev)
      alpha = Math.max(alpha, ev)
      if (beta <= alpha) break
    }
    return maxEval
  } else {
    let minEval = Infinity
    for (const move of moves) {
      chess.move(move)
      const ev = alphaBeta(chess, depth - 1, alpha, beta, true)
      chess.undo()
      minEval = Math.min(minEval, ev)
      beta = Math.min(beta, ev)
      if (beta <= alpha) break
    }
    return minEval
  }
}

// The best move and its score after searching `depth` plies.
function searchBest(chess: Chess, depth: number): { move: Move; score: number } | null {
  const maximizing = chess.turn() === 'w'
  let alpha = -Infinity
  let beta = Infinity
  let best: { move: Move; score: number } | null = null

  for (const move of orderMoves(chess.moves({ verbose: true }))) {
    chess.move(move)
    const score = alphaBeta(chess, depth - 1, alpha, beta, !maximizing)
    chess.undo()
    if (!best || (maximizing ? score > best.score : score < best.score)) best = { move, score }
    if (maximizing) alpha = Math.max(alpha, score)
    else beta = Math.min(beta, score)
  }
  return best
}

// Minimax runs on the main thread, so the fallback for the Stockfish levels stops at depth 4.
const MAX_MINIMAX_DEPTH = 4

export function findBestMove(chess: Chess, difficulty: Difficulty): Move | null {
  if (difficulty > 2) return searchBest(chess, Math.min(difficulty, MAX_MINIMAX_DEPTH))?.move ?? null

  // The two easiest levels misjudge each move by a random amount.
  const noise = difficulty === 1 ? 200 : 80
  const sign = chess.turn() === 'w' ? 1 : -1
  let best: { move: Move; score: number } | null = null
  for (const move of chess.moves({ verbose: true })) {
    chess.move(move)
    const score = sign * alphaBeta(chess, difficulty - 1, -Infinity, Infinity, sign === -1) + (Math.random() - 0.5) * noise
    chess.undo()
    if (!best || score > best.score) best = { move, score }
  }
  return best?.move ?? null
}

// How a move compares with the best one. Evaluations are from white's perspective.
export interface MoveComparison {
  evalAfter: number
  bestMove: string | null
  bestEval: number
  punishment: string | null  // the opponent's best reply, if known
}

export function compareMove(chess: Chess, moveSan: string): MoveComparison {
  // Both searched equally deep, or the comparison would miss what the move allows.
  const best = searchBest(chess, 3)!
  chess.move(moveSan)
  const evalAfter = alphaBeta(chess, 2, -Infinity, Infinity, chess.turn() === 'w')
  chess.undo()
  return { evalAfter, bestMove: best.move.san, bestEval: best.score, punishment: null }
}

// --- Stockfish ---

// Depth for evaluating positions and moves; the opponent's depth depends on the level.
const ANALYSIS_DEPTH = 10

// The legal move for Stockfish's UCI notation, e.g. "e2e4" or "e7e8q".
function uciMove(chess: Chess, uci: string | null): Move | null {
  return chess.moves({ verbose: true }).find(m => m.lan === uci) ?? null
}

export async function findBestMoveSF(chess: Chess, difficulty: StockfishLevel): Promise<Move | null> {
  const { skill, depth } = SF_CONFIG[difficulty]
  return uciMove(chess, await stockfish.findBestMove(chess.fen(), depth, skill))
}

async function analyzeSF(chess: Chess): Promise<{ score: number; bestMove: string | null }> {
  // Stockfish never sends "bestmove" for a finished game, which would block all later searches.
  if (chess.isGameOver()) return { score: evaluatePosition(chess), bestMove: null }
  // Stockfish scores from the side to move. Read it now: the board may change during the search.
  const sign = chess.turn() === 'w' ? 1 : -1
  const { score, bestMove } = await stockfish.evaluate(chess.fen(), ANALYSIS_DEPTH)
  return { score: sign * score, bestMove }
}

export async function evaluatePositionSF(chess: Chess): Promise<number> {
  return (await analyzeSF(chess)).score
}

export async function compareMoveSF(chess: Chess, moveSan: string): Promise<MoveComparison> {
  const best = uciMove(chess, (await analyzeSF(chess)).bestMove)

  const after = new Chess(chess.fen())
  after.move(moveSan)
  const { score: evalAfter, bestMove: reply } = await analyzeSF(after)

  // Evaluated after the move too, so that both scores come from the same depth.
  const bestEval = best && best.san !== moveSan ? (await analyzeSF(new Chess(best.after))).score : evalAfter

  return { evalAfter, bestMove: best?.san ?? null, bestEval, punishment: uciMove(after, reply)?.san ?? null }
}
