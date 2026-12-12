import { DIFFICULTY_LABELS, type Difficulty } from '../types.ts'

interface DifficultyColorPickerProps {
  difficulty: Difficulty
  onDifficultyChange: (d: Difficulty) => void
  playerColor: 'w' | 'b'
  onColorChange: (c: 'w' | 'b') => void
}

const LEVELS = Object.keys(DIFFICULTY_LABELS).map(Number) as Difficulty[]

export function DifficultyColorPicker({ difficulty, onDifficultyChange, playerColor, onColorChange }: DifficultyColorPickerProps) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 shrink-0">
      <div className="flex items-center gap-1.5">
        <span className="text-xs font-semibold text-[var(--muted)]">Difficulty:</span>
        <select
          aria-label="Difficulty"
          className="rounded-[0.5rem] min-h-[2.75rem] px-2 text-sm font-semibold border border-[var(--line)] bg-[var(--paper)] text-[var(--ink)]"
          value={difficulty}
          onChange={(e) => onDifficultyChange(Number(e.target.value) as Difficulty)}
        >
          {LEVELS.map(d => <option key={d} value={d}>{d} · {DIFFICULTY_LABELS[d]}</option>)}
        </select>
      </div>
      <div className="flex items-center gap-1.5">
        <span className="text-xs font-semibold text-[var(--muted)]">Play as:</span>
        <div className="flex gap-0.5">
          <Pill active={playerColor === 'w'} onClick={() => onColorChange('w')}>White</Pill>
          <Pill active={playerColor === 'b'} onClick={() => onColorChange('b')}>Black</Pill>
        </div>
      </div>
    </div>
  )
}

function Pill({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      className={`rounded-[0.5rem] min-h-[2.75rem] min-w-[2.75rem] px-3 text-sm font-semibold ${
        active ? 'bg-[var(--accent)] text-white' : 'bg-[var(--glass)] text-[var(--muted)] hover:bg-[var(--glass-hover)]'
      }`}
      onClick={onClick}
    >
      {children}
    </button>
  )
}
