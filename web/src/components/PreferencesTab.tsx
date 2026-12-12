import { useId, type CSSProperties, type ReactNode } from 'react'
import { Chess } from 'chess.js'
import { Board } from './Board.tsx'
import { Piece } from './Piece.tsx'
import { BOARD_PRESETS, PIECE_PRESETS, PIECES, boardColors, boardPreset, boardVars, pieceVars, resolveTheme } from '../services/appearance.ts'
import { TEXT_SIZES, defaultPreferences, type Preferences, type PieceTheme, type BoardTheme, type Settings } from '../services/settings.ts'

interface PreferencesTabProps {
  settings: Settings
  updateSettings: (patch: Partial<Settings>) => void
}

const BOARD_LABELS: Record<BoardTheme, string> = {
  classic: 'Brown', green: 'Green', blue: 'Blue', icy: 'Ice', purple: 'Purple', coral: 'Coral',
  grey: 'Grey', dark: 'Dark', midnight: 'Night', custom: 'Custom',
}
const PIECE_LABELS: Record<PieceTheme, string> = {
  classic: 'Classic', wood: 'Wood', soft: 'Soft', red: 'Red', blue: 'Blue', custom: 'Custom',
}

// A position with a last move (a7-a6) and a selected bishop that has quiet moves and captures.
const PREVIEW_CHESS = new Chess('r1bqkbnr/1ppp1ppp/p1n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 4')
const PREVIEW_LAST_MOVE = { from: 'a7', to: 'a6' } as const

export function PreferencesTab({ settings, updateSettings }: PreferencesTabProps) {
  const theme = resolveTheme(settings.theme)
  const board = boardColors(settings, theme)
  const toggle = (key: keyof Preferences, label: string, description: string) => (
    <ToggleRow label={label} description={description} value={settings[key] === true} onChange={(on) => updateSettings({ [key]: on })} />
  )

  return (
    // GameShell does not scroll, so this screen is its own scroll area over the play area.
    <div className="absolute inset-0 overflow-y-auto bg-[var(--paper)] px-3 pt-4 pb-8 sm:px-5">
      <div className="mx-auto max-w-3xl space-y-7">
        <Section title="Appearance">
          <SegmentRow
            label="Text size"
            options={TEXT_SIZES.map((size) => ({
              value: size,
              name: `${Math.round((size / 16) * 100)}%`,
              content: <span style={{ fontSize: size }}>A</span>,
            }))}
            value={settings.textSize}
            onChange={(textSize) => updateSettings({ textSize })}
          />
          <SegmentRow
            label="Theme"
            options={[{ value: 'system', name: 'System' }, { value: 'light', name: 'Light' }, { value: 'dark', name: 'Dark' }]}
            value={settings.theme}
            onChange={(value) => updateSettings({ theme: value })}
          />
          <SegmentRow
            label="Motion"
            options={[{ value: 'full', name: 'Full' }, { value: 'reduced', name: 'Reduced' }]}
            value={settings.motion}
            onChange={(motion) => updateSettings({ motion })}
          />
        </Section>

        <Section title="Board and pieces">
          <div className="landscape:flex landscape:flex-row-reverse landscape:items-start landscape:gap-5">
            {/* Stays in view while the colours below it are tried out. */}
            <div className="sticky top-0 z-10 -mt-4 bg-[var(--paper)] py-4 landscape:w-2/5 landscape:shrink-0" role="img" aria-label="Preview of the board">
              <div inert className="mx-auto max-w-[30svh] landscape:max-w-none [&_.chess-board]:shadow-none">
                <Board
                  chess={PREVIEW_CHESS}
                  flipped={false}
                  playerColor="w"
                  onMove={() => false}
                  lastMove={PREVIEW_LAST_MOVE}
                  selectedSquare="b5"
                />
              </div>
            </div>

            <div className="min-w-0 flex-1 space-y-5">
              <SwatchGroup label="Board colours">
                {[...BOARD_PRESETS, 'custom' as const].map((id) => {
                  const colors = id === 'custom' ? boardColors({ ...settings, boardTheme: 'custom' }, theme) : boardPreset(id, theme)
                  return (
                    <Swatch key={id} label={BOARD_LABELS[id]} selected={settings.boardTheme === id} onClick={() => updateSettings({ boardTheme: id })} style={boardVars(colors)}>
                      <path fill="var(--board-light)" d="M0 0h90v45H0z" />
                      <path fill="var(--board-dark)" d="M45 0h45v22.5H0V45h45V0z" />
                    </Swatch>
                  )
                })}
              </SwatchGroup>
              {settings.boardTheme === 'custom' && (
                <div className="grid grid-cols-2 gap-2">
                  <ColorInput label="Light squares" value={settings.customBoard.light} onChange={(light) => updateSettings({ customBoard: { ...settings.customBoard, light } })} />
                  <ColorInput label="Dark squares" value={settings.customBoard.dark} onChange={(dark) => updateSettings({ customBoard: { ...settings.customBoard, dark } })} />
                </div>
              )}

              <SwatchGroup label="Piece colours">
                {[...PIECE_PRESETS, 'custom' as const].map((id) => (
                  <Swatch
                    key={id}
                    label={PIECE_LABELS[id]}
                    selected={settings.pieceTheme === id}
                    onClick={() => updateSettings({ pieceTheme: id })}
                    style={pieceVars(id === 'custom' ? settings.customPieces : PIECES[id], board)}
                  >
                    <path fill="var(--board-light)" d="M0 0h45v45H0z" />
                    <path fill="var(--board-dark)" d="M45 0h45v45H45z" />
                    <Piece color="b" type="n" x={2} y={2} width={41} height={41} />
                    <Piece color="w" type="n" x={47} y={2} width={41} height={41} />
                  </Swatch>
                ))}
              </SwatchGroup>
              {settings.pieceTheme === 'custom' && (
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <ColorInput label="White pieces" value={settings.customPieces.white} onChange={(white) => updateSettings({ customPieces: { ...settings.customPieces, white } })} />
                    <ColorInput label="Black pieces" value={settings.customPieces.black} onChange={(black) => updateSettings({ customPieces: { ...settings.customPieces, black } })} />
                  </div>
                  <p className="text-xs text-[var(--muted)]">Colours that are too close together are adjusted so you can always tell the pieces apart.</p>
                </div>
              )}

              <div className="space-y-2">
                {toggle('showCoordinates', 'Coordinates', 'Letters and numbers on the edge of the board')}
                {toggle('showLegalMoves', 'Legal moves', 'Mark where the selected piece can go')}
                {toggle('showLastMove', 'Last move', 'Highlight the move that was just played')}
              </div>
            </div>
          </div>
        </Section>

        <Section title="Assistance">
          {toggle('audio', 'Audio narration', 'Speak moves and coaching aloud, when sound is on in the top bar')}
          {toggle('showCoaching', 'Show coaching', 'Display analysis of your moves')}
          {toggle('showEvalBar', 'Evaluation bar', 'Show position evaluation on the board')}
        </Section>

        <div className="flex flex-col items-center gap-3">
          <button
            type="button"
            className="min-h-[44px] rounded-[0.75rem] border border-[var(--line-strong)] bg-[var(--glass)] px-5 text-sm font-semibold text-[var(--ink)] hover:bg-[var(--glass-hover)]"
            onClick={() => updateSettings(defaultPreferences)}
          >
            Reset to defaults
          </button>
          <p className="text-center text-xs text-[var(--muted)]">Your game, difficulty and history are not affected.</p>
          <a href="https://freegamestore.online" target="_blank" rel="noopener" className="flex min-h-[44px] items-center text-[0.7rem] font-medium text-[var(--muted)] hover:text-[var(--ink)] transition-colors">
            Part of FreeGameStore — free forever
          </a>
        </div>
      </div>
    </div>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h3 className="text-[0.65rem] font-bold uppercase tracking-[0.2em] text-[var(--muted)]">{title}</h3>
      <div className="space-y-2">
        {children}
      </div>
    </section>
  )
}

function SegmentRow<T extends string | number>({ label, options, value, onChange }: {
  label: string
  options: { value: T; name: string; content?: ReactNode }[]
  value: T
  onChange: (v: T) => void
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
      <span className="text-sm font-medium text-[var(--ink)]">{label}</span>
      <div className="flex gap-0.5 rounded-[0.75rem] border border-[var(--line)] bg-[var(--glass-soft)] p-0.5">
        {options.map((opt) => (
          <button
            key={opt.value}
            type="button"
            aria-label={opt.name}
            aria-pressed={value === opt.value}
            className={`min-h-[44px] min-w-[44px] rounded-[0.6rem] px-2 text-xs font-semibold ${
              value === opt.value
                ? 'bg-[var(--accent)] text-[var(--paper)] shadow-sm'
                : 'text-[var(--muted)] hover:text-[var(--ink)]'
            }`}
            onClick={() => onChange(opt.value)}
          >
            {opt.content ?? opt.name}
          </button>
        ))}
      </div>
    </div>
  )
}

function ToggleRow({ label, description, value, onChange }: {
  label: string
  description: string
  value: boolean
  onChange: (v: boolean) => void
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={value}
      className="flex min-h-[44px] w-full items-center justify-between gap-4 rounded-[1rem] border border-[var(--line)] bg-[var(--glass-soft)] px-4 py-3 text-left"
      onClick={() => onChange(!value)}
    >
      <div>
        <div className="text-sm font-medium text-[var(--ink)]">{label}</div>
        <div className="text-xs text-[var(--muted)]">{description}</div>
      </div>
      <div className={`relative h-6 w-10 shrink-0 rounded-full transition-colors ${value ? 'bg-[var(--accent)]' : 'bg-[var(--line-strong)]'}`}>
        <div className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${value ? 'translate-x-4' : 'translate-x-0.5'}`} />
      </div>
    </button>
  )
}

function SwatchGroup({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label}>
      <div className="mb-2 text-sm font-medium text-[var(--ink)]">{label}</div>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(4rem,1fr))] gap-2">{children}</div>
    </div>
  )
}

// A 2:1 picture of the colours; `style` sets the variables the drawing uses.
function Swatch({ label, selected, onClick, style, children }: {
  label: string
  selected: boolean
  onClick: () => void
  style: CSSProperties
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      className={`min-h-[44px] rounded-[0.75rem] border-2 p-1 text-xs font-semibold ${
        selected ? 'border-[var(--accent)] text-[var(--ink)]' : 'border-[var(--line)] text-[var(--muted)] hover:text-[var(--ink)]'
      }`}
      style={style}
      onClick={onClick}
    >
      <svg viewBox="0 0 90 45" aria-hidden="true" className="mb-1 w-full rounded-[0.4rem]">{children}</svg>
      {label}
    </button>
  )
}

function ColorInput({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const id = useId()
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-xs font-medium text-[var(--muted)]">{label}</label>
      <input
        id={id}
        type="color"
        className="block h-[44px] w-full cursor-pointer rounded-[0.6rem] border border-[var(--line-strong)] bg-[var(--glass)] p-1"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  )
}
