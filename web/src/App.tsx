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

function parseRoute(): { mode: Mode } {
  const path = window.location.pathname
  return { mode: PATH_TO_MODE[path] ?? 'play' }
}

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
        <li>Click any move in the move list to see the engine's recommended alternative</li>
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
      className={`flex items-center gap-1 rounded-lg px-3 py-2 min-h-[2.75rem] min-w-[2.5rem] sm:min-w-[2.75rem] text-xs font-bold transition ${
        active
          ? 'bg-[var(--ink)] text-[var(--paper)]'
          : 'text-[var(--muted)] hover:text-[var(--ink)]'
      }`}
      onClick={onClick}
    >
      <Icon className="h-4 w-4" strokeWidth={1.7} />
    </button>
  )
}

export default function App() {
  const initial = parseRoute()
  const [mode, setMode] = useState<Mode>(initial.mode)
  // Puzzle to open when the player retries one from the history
  const [, setRetryPuzzleId] = useState<string>()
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
    const onPop = () => {
      const r = parseRoute()
      setMode(r.mode)
    }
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
          />
        )}
        {mode === 'history' && (
          <HistoryTab onRetryPuzzle={id => { setRetryPuzzleId(id); navigate('puzzles') }} />
        )}
        {mode === 'preferences' && (
          <section className="h-full overflow-y-auto rounded-[1.25rem] bg-[var(--panel-quiet)] p-3 sm:p-4 lg:rounded-[1.5rem] lg:p-5">
            <PreferencesTab settings={settings} updateSettings={updateSettings} />
          </section>
        )}
      </div>
    </GameShell>
  )
}
