import type { Puzzle } from '../types.ts'

export const SOLVED_KEY = 'freechess-puzzles-solved'
const FILTER_KEY = 'freechess-puzzle-filter'

// Lower bound inclusive, upper bound exclusive.
export const PUZZLE_BANDS = [
  { id: 'easy', label: 'Easy', range: 'under 1200', min: 0, max: 1200 },
  { id: 'medium', label: 'Medium', range: '1200-1599', min: 1200, max: 1600 },
  { id: 'hard', label: 'Hard', range: '1600-1999', min: 1600, max: 2000 },
  { id: 'expert', label: 'Expert', range: '2000+', min: 2000, max: Infinity },
] as const

export interface PuzzleFilter {
  band: 'all' | (typeof PUZZLE_BANDS)[number]['id']
  theme: string  // Lichess theme key, or 'all'
}

// Tags about length, evaluation or who played, which are not something to practise.
export const NON_TRAINING_THEMES = new Set([
  'oneMove', 'short', 'long', 'veryLong',
  'equality', 'advantage', 'crushing', 'mate',
  'master', 'masterVsMaster', 'superGM',
])

const MIN_PUZZLES_PER_THEME = 100

const THEME_NAMES: Record<string, string> = {
  attackingF2F7: 'Attacking f2 or f7',
  morphysMate: "Morphy's mate",
  pillsburysMate: "Pillsbury's mate",
  queenRookEndgame: 'Queen and rook endgame',
  underPromotion: 'Underpromotion',
  xRayAttack: 'X-ray attack',
}

// 'mateIn2' -> 'Mate in 2'
export function themeName(theme: string): string {
  if (THEME_NAMES[theme]) return THEME_NAMES[theme]
  const words = theme.replace(/[A-Z]|\d+/g, w => ` ${w.toLowerCase()}`)
  return words[0].toUpperCase() + words.slice(1)
}

export function trainingThemes(puzzles: Puzzle[]): string[] {
  const counts = new Map<string, number>()
  for (const p of puzzles) {
    for (const t of p.themes) counts.set(t, (counts.get(t) ?? 0) + 1)
  }
  return [...counts.keys()]
    .filter(t => counts.get(t)! >= MIN_PUZZLES_PER_THEME && !NON_TRAINING_THEMES.has(t))
    .sort((a, b) => themeName(a).localeCompare(themeName(b)))
}

export function filterPuzzles(puzzles: Puzzle[], { band, theme }: PuzzleFilter): Puzzle[] {
  const range = PUZZLE_BANDS.find(b => b.id === band)
  return puzzles.filter(p =>
    (!range || (p.rating >= range.min && p.rating < range.max)) &&
    (theme === 'all' || p.themes.includes(theme)),
  )
}

// Random unsolved puzzle other than the current one; repeats only when nothing else is left.
export function pickPuzzle(
  matching: Puzzle[],
  solved: Record<string, boolean>,
  currentId?: string,
): Puzzle | undefined {
  const others = matching.filter(p => p.id !== currentId)
  const unsolved = others.filter(p => !solved[p.id])
  const pool = unsolved.length > 0 ? unsolved : others.length > 0 ? others : matching
  return pool[Math.floor(Math.random() * pool.length)]
}

export function loadSolvedPuzzles(): Record<string, boolean> {
  try { return JSON.parse(localStorage.getItem(SOLVED_KEY) || '{}') } catch { return {} }
}

export function loadPuzzleFilter(): PuzzleFilter {
  try {
    const raw = localStorage.getItem(FILTER_KEY)
    if (raw) return JSON.parse(raw)
  } catch { /* ignore */ }
  return { band: 'all', theme: 'all' }
}

export function savePuzzleFilter(filter: PuzzleFilter) {
  try { localStorage.setItem(FILTER_KEY, JSON.stringify(filter)) } catch { /* ignore */ }
}
