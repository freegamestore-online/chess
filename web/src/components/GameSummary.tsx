import { computeAccuracy, moveLosses } from '../services/analysis.ts'
import type { MoveAnalysis } from '../types.ts'

interface GameSummaryProps {
  analyses: Record<number, MoveAnalysis>
  history: string[]
  playerColor: 'w' | 'b'
  onReviewMove: (moveIndex: number) => void
}

export function GameSummary({ analyses, history, playerColor, onReviewMove }: GameSummaryProps) {
  const accuracy = computeAccuracy(analyses, playerColor)
  if (accuracy === null) return null

  const losses = moveLosses(analyses, playerColor)
  const analyzedCount = losses.length
  const worst = losses.reduce((a, b) => (b.loss > a.loss ? b : a))
  const count = (category: MoveAnalysis['category']) =>
    Object.values(analyses).filter(a => a.category === category).length

  return (
    <div className="rounded-[1rem] border border-[var(--accent)]/30 bg-[var(--glass-soft)] p-3 text-sm">
      <div className="mb-2 flex items-baseline justify-between">
        <div className="text-[0.6rem] font-bold uppercase tracking-[0.15em] text-[var(--muted)]">Game review</div>
        <div className="text-[0.7rem] text-[var(--muted)]">
          {analyzedCount} move{analyzedCount === 1 ? '' : 's'} analyzed
        </div>
      </div>

      <div className="mb-3 flex items-baseline gap-2">
        <span className="text-3xl font-bold text-[var(--ink)]">{accuracy}%</span>
        <span className="text-xs text-[var(--muted)]">accuracy</span>
      </div>

      <div className="grid grid-cols-4 gap-1.5 text-center text-xs">
        <StatCell value={count('brilliant')} label="Brilliant" tone="text-[#1bada6]" />
        <StatCell value={count('inaccuracy')} label="Inacc." tone="text-[var(--warning)]" />
        <StatCell value={count('mistake')} label="Mistakes" tone="text-[#e87040]" />
        <StatCell value={count('blunder')} label="Blunders" tone="text-[var(--error)]" />
      </div>

      {worst.loss >= 100 && (
        <button
          type="button"
          onClick={() => onReviewMove(worst.index)}
          className="mt-3 w-full rounded-[0.5rem] border border-[var(--line)] bg-[var(--glass)] px-3 py-2 text-left text-xs hover:bg-[var(--glass-hover)]"
        >
          <span className="text-[var(--muted)]">Biggest swing:</span>{' '}
          <span className="font-semibold text-[var(--ink)]">
            move {Math.floor(worst.index / 2) + 1}
            {worst.index % 2 === 0 ? '' : '…'}{' '}
            ({history[worst.index]})
          </span>{' '}
          <span className="text-[var(--muted)]">— jump to review</span>
        </button>
      )}
    </div>
  )
}

function StatCell({ value, label, tone }: { value: number; label: string; tone: string }) {
  return (
    <div className="rounded-[0.5rem] border border-[var(--line)] bg-[var(--glass)] py-1.5">
      <div className={`text-lg font-bold ${tone}`}>{value}</div>
      <div className="text-[0.6rem] text-[var(--muted)] uppercase tracking-wider">{label}</div>
    </div>
  )
}
