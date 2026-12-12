import { useMemo } from 'react'
import { formatDuration } from '../services/format.ts'
import type { HistoryData } from '../services/history.ts'
import { gameStats, puzzleStats, type Score, type SolveRate } from '../services/stats.ts'
import { DIFFICULTY_LABELS } from '../types.ts'
import { HistoryList } from './HistoryList.tsx'

const percent = (value: number | null) => (value === null ? '–' : `${value}%`)

export function HistoryStats({ data, solvedPuzzles }: { data: HistoryData; solvedPuzzles: number }) {
  const games = useMemo(() => gameStats(data.games), [data.games])
  const puzzles = useMemo(() => puzzleStats(data.puzzleAttempts), [data.puzzleAttempts])
  const winRate = games.finished ? Math.round((games.total.win / games.finished) * 100) : null

  return (
    <>
      <Panel title="Games">
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
          <Tile value={games.finished} label="Finished" />
          <Tile value={percent(winRate)} label="Won" />
          <Tile value={percent(games.accuracy)} label="Avg. accuracy" />
          <Tile value={formatDuration(games.playedMs)} label="Time played" />
        </div>
        {games.finished > 0 && <ScoreBar label="All levels" score={games.total} />}
        {games.byLevel.map(({ difficulty, score }) => (
          <ScoreBar key={difficulty} label={`${difficulty} · ${DIFFICULTY_LABELS[difficulty]}`} score={score} />
        ))}
        {games.unfinished > 0 && (
          <p className="text-xs text-[var(--muted)]">
            Plus {games.unfinished} unfinished, counted only in the time played.
          </p>
        )}
      </Panel>

      <Panel title="Puzzles">
        <div className="grid grid-cols-3 gap-1.5">
          <Tile value={solvedPuzzles} label="Solved" />
          <Tile value={puzzles.attempts} label="Attempts" />
          <Tile value={percent(puzzles.firstTryRate)} label="First try" />
        </div>
        <p className="text-xs text-[var(--muted)]">First try means solved with no wrong move and no hint.</p>
      </Panel>

      <Panel title="Puzzles by rating">
        <HistoryList items={puzzles.byRating} empty="No finished puzzle attempts yet.">
          {rate => <RateBar key={rate.label} {...rate} />}
        </HistoryList>
      </Panel>
      <Panel title="Puzzles by theme">
        <HistoryList items={puzzles.byTheme} empty="No finished puzzle attempts yet.">
          {rate => <RateBar key={rate.label} {...rate} />}
        </HistoryList>
      </Panel>
    </>
  )
}

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2 rounded-[1rem] border border-[var(--line)] bg-[var(--glass-soft)] p-3">
      <h3 className="text-[0.65rem] font-bold uppercase tracking-[0.2em] text-[var(--muted)]">{title}</h3>
      {children}
    </section>
  )
}

function Tile({ value, label }: { value: number | string; label: string }) {
  return (
    <div className="rounded-[0.5rem] border border-[var(--line)] bg-[var(--glass)] py-1.5 text-center">
      <div className="text-lg font-bold text-[var(--ink)]">{value}</div>
      <div className="text-[0.6rem] uppercase tracking-wider text-[var(--muted)]">{label}</div>
    </div>
  )
}

function ScoreBar({ label, score }: { label: string; score: Score }) {
  return (
    <div>
      <div className="flex justify-between text-xs text-[var(--muted)]">
        <span className="font-semibold text-[var(--ink)]">{label}</span>
        <span>{score.win} won · {score.draw} drawn · {score.loss} lost</span>
      </div>
      <div className="mt-1 flex h-2 gap-0.5 overflow-hidden rounded-full">
        {score.win > 0 && <div className="bg-[var(--success)]" style={{ flexGrow: score.win }} />}
        {score.draw > 0 && <div className="bg-[var(--muted)]" style={{ flexGrow: score.draw }} />}
        {score.loss > 0 && <div className="bg-[var(--error)]" style={{ flexGrow: score.loss }} />}
      </div>
    </div>
  )
}

function RateBar({ label, attempts, solved }: SolveRate) {
  return (
    <li>
      <div className="flex justify-between text-xs text-[var(--muted)]">
        <span className="font-semibold text-[var(--ink)]">{label}</span>
        <span>{solved} of {attempts} solved</span>
      </div>
      <div className="mt-1 h-2 overflow-hidden rounded-full bg-[var(--line-strong)]">
        <div className="h-full bg-[var(--accent)]" style={{ width: `${(solved / attempts) * 100}%` }} />
      </div>
    </li>
  )
}
