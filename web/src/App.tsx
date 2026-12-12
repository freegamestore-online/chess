import { useState, useEffect, useCallback } from 'react'
import { GameShell, GameTopbar, GameAuth } from '@freegamestore/games'
import { History as HistoryIcon, Puzzle as PuzzleIcon, Settings2, type LucideIcon } from 'lucide-react'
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
        <li>Toggle the "Mic Off" button to enable</li>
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

function ModeButton({ label, icon: Icon, active, onClick }: { label: string; icon: LucideIcon; active: boolean; onClick: () => void }) {
  return (
    <button
      aria-label={label}
      aria-pressed={active}
      className="flex items-center justify-center min-h-[2.75rem] min-w-[2.5rem] sm:min-w-[2.75rem]"
      onClick={onClick}
    >
      {/* The button is taller than the bar, for an easy tap; the highlight fits inside it. */}
      <span className={`rounded-lg p-1 ${active ? 'bg-[var(--ink)] text-[var(--paper)]' : 'text-[var(--muted)] hover:text-[var(--ink)]'}`}>
        <Icon className="h-4 w-4" strokeWidth={1.7} />
      </span>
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

  const toggle = (m: Mode) => {
    setRetryPuzzleId(undefined)
    navigate(mode === m ? 'play' : m)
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
              <ModeButton label="Puzzles" icon={PuzzleIcon} active={mode === 'puzzles'} onClick={() => toggle('puzzles')} />
              <ModeButton label="History" icon={HistoryIcon} active={mode === 'history'} onClick={() => toggle('history')} />
              <ModeButton label="Preferences" icon={Settings2} active={mode === 'preferences'} onClick={() => toggle('preferences')} />
              <GameAuth />
            </>
          }
        />
      }
    >
      <div className="relative w-full h-full">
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
      </div>
    </GameShell>
  )
}
