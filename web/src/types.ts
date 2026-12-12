export type Mode = 'play' | 'puzzles' | 'history' | 'preferences'

export interface Puzzle {
  id: string
  fen: string
  // Space-separated UCI moves: first is opponent's setup move, rest is the solution
  moves: string
  rating: number
  themes: string[]
}

export type PuzzleStatus = 'playing' | 'solved' | 'failed'

export type Difficulty = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10

export const DIFFICULTY_LABELS: Record<Difficulty, string> = {
  1: 'Beginner',
  2: 'Easy',
  3: 'Casual',
  4: 'Intermediate',
  5: 'Club',
  6: 'Strong club',
  7: 'Expert',
  8: 'Master',
  9: 'Grandmaster',
  10: 'Stockfish Max',
}

export type PlayerColor = 'w' | 'b'

export type GameStatus = 'playing' | 'checkmate' | 'stalemate' | 'draw' | 'resigned'

export interface GameState {
  playerColor: PlayerColor
  difficulty: Difficulty
  status: GameStatus
  winner?: PlayerColor
}

export interface MoveAnalysis {
  move: string
  evaluation: number
  bestMove: string | null
  bestEval: number
  category: 'brilliant' | 'great' | 'good' | 'inaccuracy' | 'mistake' | 'blunder'
  explanation: string
}
