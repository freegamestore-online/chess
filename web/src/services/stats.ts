import type { Difficulty } from '../types.ts'
import { computeAccuracy } from './analysis.ts'
import type { GameRecord, PuzzleAttempt } from './history.ts'
import { NON_TRAINING_THEMES, PUZZLE_BANDS, themeName } from './puzzles.ts'

export interface Score {
  win: number
  draw: number
  loss: number
}

export interface GameStats {
  finished: number
  unfinished: number
  total: Score
  byLevel: { difficulty: Difficulty; score: Score }[]
  accuracy: number | null
  playedMs: number
}

export function gameStats(games: GameRecord[]): GameStats {
  const total: Score = { win: 0, draw: 0, loss: 0 }
  const levels = new Map<Difficulty, Score>()
  const accuracies: number[] = []
  let finished = 0
  let playedMs = 0

  for (const g of games) {
    playedMs += g.playedMs
    // An unfinished game has no result, and a few opening moves say little about accuracy.
    if (g.result === 'unfinished') continue
    finished++
    const score = levels.get(g.difficulty) ?? { win: 0, draw: 0, loss: 0 }
    levels.set(g.difficulty, score)
    score[g.result]++
    total[g.result]++
    const accuracy = computeAccuracy(g.analyses, g.playerColor)
    if (accuracy !== null) accuracies.push(accuracy)
  }

  return {
    finished,
    unfinished: games.length - finished,
    total,
    byLevel: [...levels].map(([difficulty, score]) => ({ difficulty, score })).sort((a, b) => a.difficulty - b.difficulty),
    accuracy: accuracies.length ? Math.round(accuracies.reduce((a, b) => a + b) / accuracies.length) : null,
    playedMs,
  }
}

export interface SolveRate {
  label: string
  attempts: number
  solved: number
}

export interface PuzzleStats {
  attempts: number
  // Share of attempts solved without a wrong move or a hint, 0-100
  firstTryRate: number | null
  byRating: SolveRate[]
  byTheme: SolveRate[]
}

export function puzzleStats(attempts: PuzzleAttempt[]): PuzzleStats {
  // Like an unfinished game, an attempt left half-way is not counted either way.
  const ended = attempts.filter(a => a.outcome !== 'in-progress')
  const bands = new Map<string, SolveRate>()
  const themes = new Map<string, SolveRate>()

  const count = (groups: Map<string, SolveRate>, key: string, label: string, solved: boolean) => {
    const group = groups.get(key) ?? { label, attempts: 0, solved: 0 }
    groups.set(key, group)
    group.attempts++
    if (solved) group.solved++
  }

  let firstTry = 0
  for (const a of ended) {
    const solved = a.outcome === 'solved'
    if (solved && a.wrongMoves.length === 0 && a.hints === 0) firstTry++
    const band = PUZZLE_BANDS.find(b => a.rating < b.max)!
    count(bands, band.id, `${band.label} (${band.range})`, solved)
    for (const theme of a.themes) {
      if (!NON_TRAINING_THEMES.has(theme)) count(themes, theme, themeName(theme), solved)
    }
  }

  return {
    attempts: ended.length,
    firstTryRate: ended.length ? Math.round((firstTry / ended.length) * 100) : null,
    byRating: PUZZLE_BANDS.flatMap(b => bands.get(b.id) ?? []),
    byTheme: [...themes.values()].sort((a, b) => b.attempts - a.attempts),
  }
}
