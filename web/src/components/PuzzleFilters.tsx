import { PUZZLE_BANDS, themeName, type PuzzleFilter } from '../services/puzzles.ts'

interface PuzzleFiltersProps {
  filter: PuzzleFilter
  themes: string[]
  onChange: (filter: PuzzleFilter) => void
}

export function PuzzleFilters({ filter, themes, onChange }: PuzzleFiltersProps) {
  return (
    <div className="grid grid-cols-2 gap-1.5 shrink-0 landscape:pt-1.5">
      <Select
        label="Difficulty"
        value={filter.band}
        onChange={band => onChange({ ...filter, band: band as PuzzleFilter['band'] })}
      >
        <option value="all">All</option>
        {PUZZLE_BANDS.map(b => <option key={b.id} value={b.id}>{b.label} ({b.range})</option>)}
      </Select>
      <Select label="Theme" value={filter.theme} onChange={theme => onChange({ ...filter, theme })}>
        <option value="all">All</option>
        {themes.map(t => <option key={t} value={t}>{themeName(t)}</option>)}
      </Select>
    </div>
  )
}

function Select({ label, value, onChange, children }: {
  label: string
  value: string
  onChange: (value: string) => void
  children: React.ReactNode
}) {
  return (
    <label className="min-w-0 text-[0.65rem] font-semibold text-[var(--muted)]">
      {label}
      <select
        className="block w-full min-h-[2.75rem] rounded-[0.5rem] border border-[var(--line)] bg-[var(--paper)] px-2 text-sm font-semibold text-[var(--ink)]"
        value={value}
        onChange={e => onChange(e.target.value)}
      >
        {children}
      </select>
    </label>
  )
}
