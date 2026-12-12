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
    <div className="grid grid-cols-2 gap-1.5 shrink-0 text-[0.65rem] font-semibold text-[var(--muted)]">
      <label className="min-w-0">
        Difficulty
        <select
          className="block w-full rounded-[0.5rem] min-h-[2.75rem] px-2 text-sm font-semibold border border-[var(--line)] bg-[var(--paper)] text-[var(--ink)]"
          value={difficulty}
          onChange={(e) => onDifficultyChange(Number(e.target.value) as Difficulty)}
        >
          {LEVELS.map(d => <option key={d} value={d}>{d} · {DIFFICULTY_LABELS[d]}</option>)}
        </select>
      </label>
      <div role="group" aria-label="Play as">
        Play as
        <div className="flex gap-1">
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
      className={`flex-1 rounded-[0.5rem] min-h-[2.75rem] text-sm font-semibold ${
        active ? 'bg-[var(--accent)] text-[var(--paper)]' : 'bg-[var(--glass)] text-[var(--muted)] hover:bg-[var(--glass-hover)]'
      }`}
      aria-pressed={active}
      onClick={onClick}
    >
      {children}
    </button>
  )
}
