import { useState, useEffect, useCallback } from 'react'
import { GameShell, GameTopbar, GameAuth } from '@freegamestore/games'
import { ChessKnight, History as HistoryIcon, Puzzle as PuzzleIcon, Settings2, type LucideIcon } from 'lucide-react'
import { useApplySettings, useSettings } from './hooks.ts'
import { HistoryTab } from './components/HistoryTab.tsx'
import { PlayTab } from './components/PlayTab.tsx'
import { PreferencesTab } from './components/PreferencesTab.tsx'
import { PuzzleTab } from './components/PuzzleTab.tsx'
import type { Mode } from './types.ts'

const PATH_TO_MODE: Record<string, Mode> = {
  '/': 'play',
  '/play': 'play',
  '/puzzles': 'puzzles',
  '/history': 'history',
  '/preferences': 'preferences',
}

const MODE_TO_PATH: Record<Mode, string> = {
  play: '/',
  puzzles: '/puzzles',
  history: '/history',
  preferences: '/preferences',
}

const TABS: { mode: Mode; label: string; icon: LucideIcon }[] = [
  { mode: 'play', label: 'Play', icon: ChessKnight },
  { mode: 'puzzles', label: 'Puzzles', icon: PuzzleIcon },
  { mode: 'history', label: 'History', icon: HistoryIcon },
  { mode: 'preferences', label: 'Settings', icon: Settings2 },
]

const currentMode = (): Mode => PATH_TO_MODE[window.location.pathname] ?? 'play'

function RulesPanel() {
  const section = { marginTop: '0.75rem', fontWeight: 700 }
  const list = { margin: '0.25rem 0 0 1.1rem', paddingLeft: 0, listStyleType: 'disc' as const }
  return (
    <div style={{ lineHeight: 1.55 }}>
      <h3 style={{ fontWeight: 700, fontSize: '1.05rem' }}>Chess</h3>
      <p style={{ marginTop: '0.25rem' }}>
        Play against the engine, train with puzzles, control by voice.
      </p>

      <h4 style={section}>Playing</h4>
      <ul style={list}>
        <li>Tap a piece, then tap a destination to move</li>
        <li>Drag and drop works too</li>
        <li>Choose your color (White or Black) and difficulty (1 = Beginner, 10 = Stockfish Max)</li>
        <li>Undo takes back your move and the engine's reply</li>
        <li>Eval bar on the left shows position advantage</li>
        <li>Tap a move in the list to go back to it, or a coaching note to see the engine's choice</li>
      </ul>

      <h4 style={section}>Puzzles</h4>
      <ul style={list}>
        <li>10,000 puzzles from Lichess; choose a difficulty and a theme</li>
        <li>Solve the position with the strongest move; wrong moves revert</li>
        <li>Hint highlights the correct piece</li>
        <li>Progress saved locally on this device</li>
      </ul>

      <h4 style={section}>Voice control</h4>
      <ul style={list}>
        <li>Tap Voice to turn it on or off</li>
        <li>Say moves like "e4", "knight to f3", "bishop c4", "castle kingside"</li>
        <li>"Undo", "new game", or "resign" also work</li>
      </ul>

      <h4 style={section}>History</h4>
      <ul style={list}>
        <li>Every game and puzzle attempt is saved, on this device only</li>
        <li>Open History to replay games, see your stats, and export a file to keep a copy</li>
      </ul>

      <h4 style={section}>Online multiplayer?</h4>
      <p style={{ margin: '0.25rem 0 0 0' }}>
        Coming to <a href="https://progamestore.online" target="_blank" rel="noopener">ProGameStore</a>.
        Real-time multiplayer is a Pro-tier feature; the free version on
        FreeGameStore is single-player + puzzles only.
      </p>
    </div>
  )
}

interface TabProps {
  label: string
  icon: LucideIcon
  active: boolean
  onClick: () => void
}

function TopTab({ label, icon: Icon, active, onClick }: TabProps) {
  return (
    <button
      aria-label={label}
      aria-current={active ? 'page' : undefined}
      className="flex items-center justify-center min-h-[2.75rem] min-w-[44px]"
      onClick={onClick}
    >
      {/* The button is taller than the bar, for an easy tap; the highlight fits inside it. */}
      <span className={`flex items-center gap-1.5 rounded-lg p-1 lg:px-2 text-xs font-semibold ${active ? 'bg-[var(--ink)] text-[var(--paper)]' : 'text-[var(--muted)] hover:text-[var(--ink)]'}`}>
        <Icon className="h-4 w-4" strokeWidth={1.7} />
        <span className="hidden lg:inline">{label}</span>
      </span>
    </button>
  )
}

function BottomTab({ label, icon: Icon, active, onClick }: TabProps) {
  return (
    <button
      aria-current={active ? 'page' : undefined}
      className={`flex min-h-[3.25rem] min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-[0.7rem] font-semibold ${active ? 'text-[var(--accent)]' : 'text-[var(--muted)]'}`}
      onClick={onClick}
    >
      <Icon className="h-[1.4rem] w-[1.4rem]" strokeWidth={active ? 2.2 : 1.7} />
      {label}
    </button>
  )
}

export default function App() {
  const [mode, setMode] = useState(currentMode)
  // Puzzle to open when the player retries one from the history
  const [retryPuzzleId, setRetryPuzzleId] = useState<string>()
  const { settings, updateSettings } = useSettings()
  useApplySettings(settings)

  const navigate = useCallback((m: Mode) => {
    setMode(m)
    window.history.pushState(null, '', MODE_TO_PATH[m])
  }, [])

  const openTab = (m: Mode) => {
    if (m === mode) return
    setRetryPuzzleId(undefined)
    navigate(m)
  }

  useEffect(() => {
    const onPop = () => setMode(currentMode())
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  return (
    <GameShell
      topbar={
        <GameTopbar
          title="Chess"
          rules={<RulesPanel />}
          actions={
            <>
              <nav aria-label="Screens" className="flex phone:hidden">
                {TABS.map(tab => <TopTab key={tab.mode} {...tab} active={mode === tab.mode} onClick={() => openTab(tab.mode)} />)}
              </nav>
              <GameAuth />
            </>
          }
        />
      }
    >
      <div className="flex h-full flex-col">
        {/* A size container: boards fit themselves to it with cqh units. */}
        <main className="relative min-h-0 flex-1 [container-type:size]">
          {mode === 'play' && <PlayTab settings={settings} updateSettings={updateSettings} />}
          {mode === 'puzzles' && (
            <PuzzleTab
              flipped={settings.boardFlipped}
              onFlip={() => updateSettings({ boardFlipped: !settings.boardFlipped })}
              initialPuzzleId={retryPuzzleId}
            />
          )}
          {mode === 'history' && (
            <HistoryTab onRetryPuzzle={id => { setRetryPuzzleId(id); navigate('puzzles') }} />
          )}
          {mode === 'preferences' && <PreferencesTab settings={settings} updateSettings={updateSettings} />}
        </main>
        <nav aria-label="Screens" className="hidden phone:flex shrink-0 border-t border-[var(--line)]">
          {TABS.map(tab => <BottomTab key={tab.mode} {...tab} active={mode === tab.mode} onClick={() => openTab(tab.mode)} />)}
        </nav>
      </div>
    </GameShell>
  )
}
