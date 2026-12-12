import { useState } from 'react'
import { formatDate, formatDuration } from '../services/format.ts'
import { themeName } from '../services/puzzles.ts'
import type { PuzzleAttempt, PuzzleOutcome } from '../services/history.ts'
import { FilterSelect, HistoryList } from './HistoryList.tsx'

const OUTCOMES: [PuzzleOutcome, string][] = [['solved', 'Solved'], ['skipped', 'Skipped'], ['in-progress', 'Not finished']]
const OUTCOME_LABELS = Object.fromEntries(OUTCOMES) as Record<PuzzleOutcome, string>

export function HistoryPuzzles({ attempts, onRetry }: { attempts: PuzzleAttempt[]; onRetry: (puzzleId: string) => void }) {
  const [outcome, setOutcome] = useState<PuzzleOutcome | 'all'>('all')
  const shown = attempts.filter(a => outcome === 'all' || a.outcome === outcome)

  return (
    <>
      <FilterSelect label="Outcome" value={outcome} options={OUTCOMES} onChange={setOutcome} />
      <HistoryList
        items={shown}
        empty={attempts.length === 0 ? 'No puzzles yet. Every puzzle you try is saved here.' : 'No puzzles match this filter.'}
      >
        {a => (
          <li key={a.id} className="flex items-center gap-2 rounded-[0.75rem] border border-[var(--line)] bg-[var(--glass-soft)] px-3 py-2">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2 text-sm font-semibold text-[var(--ink)]">
                <span className={`text-[0.65rem] font-bold uppercase tracking-wider ${a.outcome === 'solved' ? 'text-[var(--success)]' : 'text-[var(--muted)]'}`}>
                  {OUTCOME_LABELS[a.outcome]}
                </span>
                #{a.puzzleId} · {a.rating}
                <span className="ml-auto text-xs font-normal text-[var(--muted)]">{formatDate(a.startedAt)}</span>
              </div>
              <div className="mt-1 text-xs text-[var(--muted)]">
                Wrong moves {a.wrongMoves.length} · Hints {a.hints} · {formatDuration((a.endedAt ?? a.updatedAt) - a.startedAt)}
              </div>
              <div className="text-xs text-[var(--muted)]">{a.themes.map(themeName).join(', ')}</div>
            </div>
            <button
              type="button"
              aria-label={`Retry puzzle ${a.puzzleId}`}
              onClick={() => onRetry(a.puzzleId)}
              className="min-h-[2.75rem] min-w-[2.75rem] shrink-0 rounded-[0.75rem] border border-[var(--line)] bg-[var(--glass)] px-3 text-xs font-semibold text-[var(--muted)] hover:bg-[var(--glass-hover)] hover:text-[var(--ink)]"
            >
              Retry
            </button>
          </li>
        )}
      </HistoryList>
    </>
  )
}
