import { useEffect, useState } from 'react'
import { loadSolvedPuzzles } from '../services/puzzles.ts'
import { deleteGame, listGames, listPuzzleAttempts, type HistoryData } from '../services/history.ts'
import { HistoryBackup } from './HistoryBackup.tsx'
import { HistoryGame } from './HistoryGame.tsx'
import { HistoryGames } from './HistoryGames.tsx'
import { HistoryPuzzles } from './HistoryPuzzles.tsx'
import { HistoryStats } from './HistoryStats.tsx'

const VIEWS = ['Games', 'Puzzles', 'Stats', 'Data'] as const

export function HistoryTab({ onRetryPuzzle }: { onRetryPuzzle: (puzzleId: string) => void }) {
  const [view, setView] = useState<typeof VIEWS[number]>('Games')
  const [data, setData] = useState<HistoryData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [openGameId, setOpenGameId] = useState<string | null>(null)

  // Left by an import just before it reloaded the page
  const [notice] = useState<string | undefined>(() => window.history.state?.notice)
  useEffect(() => window.history.replaceState(null, ''), [])

  useEffect(() => {
    Promise.all([listGames(), listPuzzleAttempts()])
      .then(([games, puzzleAttempts]) => setData({ games, puzzleAttempts }))
      .catch(e => setError(`Couldn't read your history (${e instanceof Error ? e.message : e}). The browser may be blocking storage, for example in private mode.`))
  }, [])

  if (error || !data) {
    return (
      <div className="flex h-full items-center justify-center p-6 text-center text-sm text-[var(--muted)]">
        {error ?? <span className="animate-pulse">Loading history...</span>}
      </div>
    )
  }

  const openGame = data.games.find(g => g.id === openGameId)

  return (
    <>
      {openGame && (
        <HistoryGame
          game={openGame}
          onBack={() => setOpenGameId(null)}
          onDelete={() => {
            deleteGame(openGame.id)
              .then(() => setData({ ...data, games: data.games.filter(g => g !== openGame) }))
              .catch(e => setError(`Couldn't delete the game (${e instanceof Error ? e.message : e}).`))
          }}
        />
      )}
      {/* Hidden rather than removed, so going back finds the same filters and position */}
      <div className={openGame ? 'hidden' : 'h-full overflow-y-auto'}>
        <div className="mx-auto flex max-w-2xl flex-col gap-3 p-3">
          {notice && <p role="status" className="text-sm font-semibold text-[var(--ink)]">{notice}</p>}
          <div role="group" aria-label="History sections" className="flex gap-1">
            {VIEWS.map(v => (
              <button
                key={v}
                type="button"
                aria-pressed={view === v}
                onClick={() => setView(v)}
                className={`min-h-[2.75rem] min-w-0 flex-1 rounded-[0.75rem] px-1 text-sm font-semibold ${
                  view === v
                    ? 'bg-[var(--accent)] text-[var(--paper)]'
                    : 'bg-[var(--glass)] text-[var(--muted)] hover:bg-[var(--glass-hover)] hover:text-[var(--ink)]'
                }`}
              >
                {v}
              </button>
            ))}
          </div>

          {view === 'Games' && <HistoryGames games={data.games} onOpen={setOpenGameId} />}
          {view === 'Puzzles' && <HistoryPuzzles attempts={data.puzzleAttempts} onRetry={onRetryPuzzle} />}
          {view === 'Stats' && <HistoryStats data={data} solvedPuzzles={Object.keys(loadSolvedPuzzles()).length} />}
          {view === 'Data' && <HistoryBackup data={data} onCleared={() => setData({ games: [], puzzleAttempts: [] })} />}
        </div>
      </div>
    </>
  )
}
