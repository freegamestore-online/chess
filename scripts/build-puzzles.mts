// Rebuilds web/public/puzzles.json from the Lichess puzzle database (CC0).
//
//   curl -O https://database.lichess.org/lichess_db_puzzle.csv.zst && zstd -d lichess_db_puzzle.csv.zst
//   node scripts/build-puzzles.mts lichess_db_puzzle.csv     (Node 22.18+, which runs TypeScript directly)
//
// Puzzles already in the file are always kept: players' solved puzzles are stored by id.
import { createReadStream, readFileSync, writeFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { NON_TRAINING_THEMES } from '../web/src/services/puzzles.ts'
import type { Puzzle } from '../web/src/types.ts'

const OUT = new URL('../web/public/puzzles.json', import.meta.url)

// 2,500 puzzles per difficulty band, spread over the band so it isn't all near one edge.
const SLICES = [
  { min: 0, max: 800, count: 900 },
  { min: 800, max: 1000, count: 800 },
  { min: 1000, max: 1200, count: 800 },
  { min: 1200, max: 1400, count: 1250 },
  { min: 1400, max: 1600, count: 1250 },
  { min: 1600, max: 1800, count: 1250 },
  { min: 1800, max: 2000, count: 1250 },
  { min: 2000, max: 2200, count: 625 },
  { min: 2200, max: 2400, count: 625 },
  { min: 2400, max: 2600, count: 625 },
  { min: 2600, max: Infinity, count: 625 },
]

// Lichess tags some twenty named mates; without a cap they would fill half the set.
const MAX_MATE_SHARE = 1 / 3

type Candidate = Puzzle & { popularity: number; plays: number }

const kept = new Map<string, Puzzle>()
for (const p of JSON.parse(readFileSync(OUT, 'utf-8')) as Puzzle[]) kept.set(p.id, p)

const candidates: Candidate[] = []
let header = true
for await (const line of createInterface({ input: createReadStream(process.argv[2]) })) {
  if (header) { header = false; continue }
  const [id, fen, moves, rating, deviation, popularity, plays, themes] = line.split(',')
  const puzzle = { id, fen, moves, rating: Number(rating), themes: themes.split(' ') }
  if (kept.has(id)) {
    kept.set(id, puzzle)
  } else if (Number(popularity) >= 85 && Number(plays) >= 500 && Number(deviation) <= 90) {
    candidates.push({ ...puzzle, popularity: Number(popularity), plays: Number(plays) })
  }
}
candidates.sort((a, b) => b.popularity - a.popularity || b.plays - a.plays || (a.id < b.id ? -1 : 1))

const isMate = (p: Puzzle) => p.themes.includes('mate')

const chosen = [...kept.values()]
for (const { min, max, count } of SLICES) {
  const inSlice = (p: Puzzle) => p.rating >= min && p.rating < max
  const byTheme = new Map<string, Candidate[]>()
  for (const p of candidates.filter(inSlice)) {
    for (const t of p.themes) {
      if (NON_TRAINING_THEMES.has(t)) continue
      if (!byTheme.has(t)) byTheme.set(t, [])
      byTheme.get(t)!.push(p)
    }
  }
  const queues = new Map([...byTheme].map(([theme, list]) => [theme, list.values()]))
  // Take the best remaining puzzle of each theme in turn, so rare themes are well represented.
  const picked = new Set<Candidate>()
  const target = count - chosen.filter(inSlice).length
  let matesLeft = Math.round(target * MAX_MATE_SHARE)
  const usable = (p: Candidate) => !picked.has(p) && (matesLeft > 0 || !isMate(p))
  while (picked.size < target) {
    for (const [theme, queue] of queues) {
      let next = queue.next()
      while (!next.done && !usable(next.value)) next = queue.next()
      if (next.done) {
        queues.delete(theme)
        continue
      }
      picked.add(next.value)
      if (isMate(next.value)) matesLeft--
      if (picked.size === target) break
    }
  }
  for (const { id, fen, moves, rating, themes } of picked) chosen.push({ id, fen, moves, rating, themes })
}

chosen.sort((a, b) => a.rating - b.rating || (a.id < b.id ? -1 : 1))
writeFileSync(OUT, `[${chosen.map(p => JSON.stringify(p)).join(',\n')}]\n`)
console.log(`${chosen.length} puzzles`)
