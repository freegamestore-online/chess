import type { GameResult } from '../services/history.ts'

const BADGES: Record<GameResult, [string, string]> = {
  win: ['Won', 'text-[var(--success)]'],
  loss: ['Lost', 'text-[var(--error)]'],
  draw: ['Draw', 'text-[var(--ink)]'],
  unfinished: ['Unfinished', 'text-[var(--muted)]'],
}

export function ResultBadge({ result }: { result: GameResult }) {
  const [label, tone] = BADGES[result]
  return <span className={`text-[0.65rem] font-bold uppercase tracking-wider ${tone}`}>{label}</span>
}
