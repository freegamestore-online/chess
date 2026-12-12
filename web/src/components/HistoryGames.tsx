import { useState } from 'react'
import { computeAccuracy } from '../services/analysis.ts'
import { formatDate } from '../services/format.ts'
import type { GameRecord, GameResult } from '../services/history.ts'
import { DIFFICULTY_LABELS, type Difficulty } from '../types.ts'
import { FilterSelect, HistoryList } from './HistoryList.tsx'
import { ResultBadge } from './ResultBadge.tsx'

const RESULTS: [GameResult, string][] = [['win', 'Won'], ['loss', 'Lost'], ['draw', 'Draw'], ['unfinished', 'Unfinished']]
const LEVELS = Object.entries(DIFFICULTY_LABELS).map(([d, label]): [Difficulty, string] => [Number(d) as Difficulty, `${d} · ${label}`])

export function HistoryGames({ games, onOpen }: { games: GameRecord[]; onOpen: (id: string) => void }) {
  const [result, setResult] = useState<GameResult | 'all'>('all')
  const [level, setLevel] = useState<Difficulty | 'all'>('all')

  const shown = games.filter(g =>
    (result === 'all' || g.result === result) && (level === 'all' || g.difficulty === level))

  return (
    <>
      <div className="flex flex-wrap gap-x-3 gap-y-1.5">
        <FilterSelect label="Result" value={result} options={RESULTS} onChange={setResult} />
        <FilterSelect label="Level" value={level} options={LEVELS} onChange={setLevel} />
      </div>
      <HistoryList
        items={shown}
        empty={games.length === 0 ? 'No games yet. Every game you play is saved here.' : 'No games match these filters.'}
      >
        {g => {
          const accuracy = computeAccuracy(g.analyses, g.playerColor)
          const moves = Math.ceil(g.moves.length / 2)
          return (
            <li key={g.id}>
              <button
                type="button"
                onClick={() => onOpen(g.id)}
                className="w-full rounded-[0.75rem] border border-[var(--line)] bg-[var(--glass-soft)] px-3 py-2 text-left hover:bg-[var(--glass-hover)]"
              >
                <div className="flex flex-wrap items-center gap-x-2 text-sm font-semibold text-[var(--ink)]">
                  <ResultBadge result={g.result} />
                  <span>Level {g.difficulty} · {DIFFICULTY_LABELS[g.difficulty]}</span>
                  <span className="ml-auto text-xs font-normal text-[var(--muted)]">{formatDate(g.startedAt)}</span>
                </div>
                <div className="mt-1 text-xs text-[var(--muted)]">
                  {g.playerColor === 'w' ? 'White' : 'Black'}
                  {g.opening && ` · ${g.opening}`}
                  {` · ${moves} move${moves === 1 ? '' : 's'}`}
                  {accuracy !== null && ` · ${accuracy}% accuracy`}
                </div>
              </button>
            </li>
          )
        }}
      </HistoryList>
    </>
  )
}
