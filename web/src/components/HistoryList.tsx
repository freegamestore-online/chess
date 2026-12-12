import { useState, type ReactNode } from 'react'

const PAGE = 50

// Renders a page at a time: thousands of rows at once would make the screen sluggish.
export function HistoryList<T>({ items, empty, children }: { items: T[]; empty: string; children: (item: T) => ReactNode }) {
  const [limit, setLimit] = useState(PAGE)

  if (items.length === 0) {
    return (
      <div className="rounded-[1rem] border border-[var(--line)] bg-[var(--glass-soft)] p-6 text-center text-sm text-[var(--muted)]">
        {empty}
      </div>
    )
  }

  return (
    <>
      <ul className="flex flex-col gap-1.5">{items.slice(0, limit).map(children)}</ul>
      {items.length > limit && (
        <button
          type="button"
          onClick={() => setLimit(limit + PAGE)}
          className="min-h-[2.75rem] rounded-[0.75rem] border border-[var(--line)] bg-[var(--glass)] px-3 text-sm font-semibold text-[var(--muted)] hover:bg-[var(--glass-hover)] hover:text-[var(--ink)]"
        >
          Show more ({items.length - limit} left)
        </button>
      )}
    </>
  )
}

export function FilterSelect<T extends string | number>({ label, value, options, onChange }: {
  label: string
  value: T | 'all'
  options: [T, string][]
  onChange: (value: T | 'all') => void
}) {
  return (
    <label className="flex min-w-0 items-center gap-1.5 text-xs font-semibold text-[var(--muted)]">
      {label}
      <select
        className="min-h-[2.75rem] min-w-0 rounded-[0.5rem] border border-[var(--line)] bg-[var(--paper)] px-2 text-sm font-semibold text-[var(--ink)]"
        value={value}
        onChange={e => onChange(options.find(([v]) => String(v) === e.target.value)?.[0] ?? 'all')}
      >
        <option value="all">All</option>
        {options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
      </select>
    </label>
  )
}
