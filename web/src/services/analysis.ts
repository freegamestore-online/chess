import { Chess, type Move, type Square } from 'chess.js'
import type { Difficulty, MoveAnalysis, PlayerColor } from '../types.ts'
import { compareMove, compareMoveSF, isMateScore, isStockfishLevel } from './engine.ts'
import { MATE, stockfish } from './stockfish.ts'

const PIECE_POINTS: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9 }
const PIECE_NAMES: Record<string, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }

// "Solid move" gets boring fast — vary the praise based on detectable move features.
function goodMoveText(move: Move): string {
  const center = new Set(['d4', 'd5', 'e4', 'e5'])
  const extendedCenter = new Set(['c3', 'c4', 'c5', 'c6', 'd3', 'd6', 'e3', 'e6', 'f3', 'f4', 'f5', 'f6'])

  if (move.captured) {
    const pts = PIECE_POINTS[move.captured] ?? 0
    const name = PIECE_NAMES[move.captured] ?? 'piece'
    return `Captures a ${name} (${pts} point${pts === 1 ? '' : 's'}).`
  }
  if (move.isKingsideCastle()) return 'Castles kingside — king safety secured.'
  if (move.isQueensideCastle()) return 'Castles queenside — king safety secured.'

  // Development: minor piece moves off its home rank
  const fromRank = parseInt(move.from[1])
  const isDevelopment = (move.piece === 'n' || move.piece === 'b') && (fromRank === 1 || fromRank === 8)
  if (isDevelopment) {
    const name = PIECE_NAMES[move.piece]
    return `Develops the ${name}.`
  }

  if (center.has(move.to)) return 'Stakes a claim in the center.'
  if (extendedCenter.has(move.to)) return 'Improves central control.'

  return 'Solid move.'
}

// Brilliant criteria: best move AND a real sacrifice (the piece can be captured for less material
// than it took) AND the position is winning. Otherwise just "best move".
function isBrilliantSacrifice(move: Move, evalAfterFromMover: number): boolean {
  if (evalAfterFromMover < 200) return false  // not winning enough to call brilliant
  const points = (piece: string | undefined) => (piece ? PIECE_POINTS[piece] ?? 99 : 0)
  const movedValue = points(move.piece)
  return movedValue > points(move.captured)
    && new Chess(move.after).moves({ verbose: true }).some(reply => reply.to === move.to && points(reply.piece) < movedValue)
}

// Centipawns given up by a move. Beyond 10 pawns a position is simply won or lost, so missing
// a mate there is not a loss.
function centipawnLoss(bestEval: number, evaluation: number, playerColor: PlayerColor): number {
  const clamp = (score: number) => Math.max(-1000, Math.min(1000, score))
  return Math.max(0, (clamp(bestEval) - clamp(evaluation)) * (playerColor === 'w' ? 1 : -1))
}

export async function analyzePlayerMove(chess: Chess, moveSan: string, playerColor: PlayerColor, difficulty: Difficulty): Promise<MoveAnalysis> {
  const { evalAfter, bestMove, bestEval, punishment } = isStockfishLevel(difficulty) && await stockfish.init()
    ? await compareMoveSF(chess, moveSan)
    : compareMove(chess, moveSan)

  const move = new Chess(chess.fen()).move(moveSan)
  const sign = playerColor === 'w' ? 1 : -1
  const loss = centipawnLoss(bestEval, evalAfter, playerColor)
  const missedMate = bestEval * sign >= MATE - 3 && !isMateScore(evalAfter)  // only a short one is worth a note

  let category: MoveAnalysis['category']
  let explanation: string

  if (missedMate && loss < 180) {
    category = 'inaccuracy'
    explanation = `Still winning, but ${bestMove} forces checkmate.`
  } else if (loss === 0) {
    // Best move. Is it actually brilliant (sacrifice + winning), or just the right move?
    if (isBrilliantSacrifice(move, evalAfter * sign)) {
      category = 'brilliant'
      explanation = 'Brilliant! A sacrifice that wins.'
    } else {
      category = 'good'
      explanation = goodMoveText(move)
    }
  } else if (loss < 30) {
    category = 'great'
    explanation = 'Great move. Very close to the engine\'s pick.'
  } else if (loss < 80) {
    category = 'good'
    explanation = goodMoveText(move)
  } else if (loss < 180) {
    category = 'inaccuracy'
    explanation = `An inaccuracy. ${bestMove} was a bit stronger.`
  } else if (loss < 400) {
    category = 'mistake'
    explanation = `Mistake. ${bestMove} was better — this drops about ${Math.round(loss / 100)} pawns.`
    if (punishment) explanation += ` Opponent's best reply: ${punishment}.`
  } else {
    category = 'blunder'
    explanation = `Blunder! ${bestMove} was the right move.`
    if (punishment) explanation += ` Opponent now plays ${punishment} for a winning advantage.`
  }

  if (move.san.endsWith('#')) {
    category = 'brilliant'
    explanation = 'Checkmate! Beautiful finish.'
  } else if (move.san.endsWith('+') && (category === 'good' || category === 'great')) {
    explanation += ' Check.'
  }

  return {
    move: moveSan,
    evaluation: evalAfter,
    bestMove: bestMove === moveSan ? null : bestMove,
    bestEval,
    category,
    explanation,
  }
}

// Centipawns given up by each analysed move of the player, keyed by move index.
export function moveLosses(analyses: Record<number, MoveAnalysis>, playerColor: PlayerColor): { index: number; loss: number }[] {
  return Object.entries(analyses).map(([index, a]) => ({
    index: Number(index),
    loss: centipawnLoss(a.bestEval, a.evaluation, playerColor),
  }))
}

// "Accuracy" as a 0-100 score using a simplified Lichess-style formula:
// 100 - average centipawn loss capped at 1000. Null when no move was analysed.
export function computeAccuracy(analyses: Record<number, MoveAnalysis>, playerColor: PlayerColor): number | null {
  const losses = moveLosses(analyses, playerColor)
  if (losses.length === 0) return null
  const avg = losses.reduce((sum, l) => sum + l.loss, 0) / losses.length
  return Math.round(100 - Math.min(1000, avg) / 10)
}

export interface BestMovePreview {
  fen: string
  bestFrom: Square
  bestTo: Square
}

// The position after the engine's recommended move, played from the position `before`.
export function previewBestMove(before: string, analysis: MoveAnalysis): BestMovePreview | null {
  const best = new Chess(before).moves({ verbose: true }).find(m => m.san === analysis.bestMove)
  return best ? { fen: best.after, bestFrom: best.from, bestTo: best.to } : null
}

// One tip for the player, whose turn it is.
export function getPositionAdvice(chess: Chess): string {
  if (chess.isCheck()) return "You're in check! You must get out of check."

  const moves = chess.moves({ verbose: true })
  const captures = moves.filter(m => m.captured).length
  if (moves.some(m => m.san.endsWith('+'))) return 'You have a check available.'
  if (captures > 0) return `You can capture ${captures} piece${captures > 1 ? 's' : ''}.`
  if (moves.length < 10) return 'Your pieces are restricted. Try to create more space.'
  return 'Look for ways to improve your piece positions.'
}

export function describeMoveSpoken(san: string, color: PlayerColor): string {
  const who = color === 'w' ? 'White' : 'Black'

  // Remove check/checkmate indicators for parsing
  const clean = san.replace(/[+#]/g, '')
  const suffix = san.includes('#') ? '. Checkmate!' : san.includes('+') ? '. Check!' : '.'

  if (clean === 'O-O') return `${who} castles kingside${suffix}`
  if (clean === 'O-O-O') return `${who} castles queenside${suffix}`

  let desc = who + ' '

  const pieceNames: Record<string, string> = {
    K: 'king', Q: 'queen', R: 'rook', B: 'bishop', N: 'knight',
  }

  let i = 0
  let piece = 'pawn'

  if (clean[i] && pieceNames[clean[i]]) {
    piece = pieceNames[clean[i]]
    i++
  }

  const isCapture = clean.includes('x')
  // Strip promotion suffix (=Q etc) BEFORE locating the destination square,
  // otherwise pawn capture-promotion like "exd8=Q" treats "=Q" as the target.
  const beforePromo = clean.split('=')[0]
  const parts = beforePromo.slice(i).replace('x', '')

  // Get the destination square (last 2 chars after stripping prefix and 'x')
  const target = parts.slice(-2)

  if (isCapture) {
    desc += `${piece} takes on ${target[0]} ${target[1]}`
  } else {
    desc += `${piece} to ${target[0]} ${target[1]}`
  }

  if (san.includes('=')) {
    desc += `, promotes to ${pieceNames[clean.split('=')[1]]}`
  }

  return desc + suffix
}
