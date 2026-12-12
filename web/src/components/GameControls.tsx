import { ArrowUpDown, Flag, Lightbulb, Mic, Plus, Undo2, type LucideIcon } from 'lucide-react'

interface GameControlsProps {
  onNewGame: () => void
  onUndo: () => void
  canUndo: boolean
  onFlip: () => void
  onResign: () => void
  canResign: boolean
  onHint: () => void
  canHint: boolean
  hintLoading: boolean
  microphoneOn: boolean
  onToggleMic: () => void
}

export function GameControls({ onNewGame, onUndo, canUndo, onFlip, onResign, canResign, onHint, canHint, hintLoading, microphoneOn, onToggleMic }: GameControlsProps) {
  return (
    <div className="grid grid-cols-6 gap-1.5 shrink-0">
      <ControlButton icon={Plus} onClick={onNewGame} label="New Game">New</ControlButton>
      <ControlButton icon={Undo2} onClick={onUndo} disabled={!canUndo}>Undo</ControlButton>
      <ControlButton icon={Lightbulb} onClick={onHint} disabled={!canHint || hintLoading}>
        {hintLoading ? 'Hint…' : 'Hint'}
      </ControlButton>
      <ControlButton icon={ArrowUpDown} onClick={onFlip}>Flip</ControlButton>
      <ControlButton icon={Mic} onClick={onToggleMic} pressed={microphoneOn}>Voice</ControlButton>
      <ControlButton icon={Flag} onClick={onResign} disabled={!canResign} className="text-[var(--error)]">Resign</ControlButton>
    </div>
  )
}

interface ControlButtonProps {
  icon: LucideIcon
  children: React.ReactNode
  onClick: () => void
  disabled?: boolean
  // For a button that switches something on and off
  pressed?: boolean
  // The obvious next step
  highlighted?: boolean
  // Full name, when the visible text is shortened
  label?: string
  className?: string
}

export function ControlButton({ icon: Icon, children, onClick, disabled, pressed, highlighted = pressed, label, className = 'text-[var(--ink)]' }: ControlButtonProps) {
  return (
    <button
      className={`flex min-h-[3.25rem] min-w-0 flex-col items-center justify-center gap-1 rounded-[0.75rem] border text-[0.7rem] leading-none font-semibold disabled:opacity-35 ${
        highlighted
          ? 'border-[var(--accent)] bg-[var(--accent)]/15 text-[var(--accent)]'
          : `border-[var(--line)] bg-[var(--glass)] hover:bg-[var(--glass-hover)] ${className}`
      }`}
      onClick={onClick}
      disabled={disabled}
      aria-pressed={pressed}
      aria-label={label}
    >
      <Icon className="h-[1.1rem] w-[1.1rem]" strokeWidth={1.8} />
      {children}
    </button>
  )
}
