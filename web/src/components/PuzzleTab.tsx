import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Chess, type Square } from 'chess.js'
import { Board } from './Board.tsx'
import { PuzzleFilters } from './PuzzleFilters.tsx'
import { savePuzzleAttempt, type PuzzleAttempt } from '../services/history.ts'
import {
  PUZZLE_BANDS, filterPuzzles, loadPuzzleFilter, pickPuzzle, savePuzzleFilter, themeName, trainingThemes,
  type PuzzleFilter,
} from '../services/puzzles.ts'
import type { Puzzle, PuzzleStatus } from '../types.ts'

const SOLVED_KEY = 'freechess-puzzles-solved'

interface PuzzleTabProps {
  flipped: boolean
  onFlip: () => void
  // Opened first instead of a random puzzle
  initialPuzzleId?: string
}

export function PuzzleTab(props: PuzzleTabProps) {
  const [puzzles, setPuzzles] = useState<Puzzle[] | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)

  // Load bundled puzzles
  useEffect(() => {
    fetch('/puzzles.json')
      .then(r => r.ok ? r.json() : Promise.reject(r.status))
      .then((data: Puzzle[]) => setPuzzles(data))
      .catch(e => setLoadError(`Couldn't load puzzles (${e}). Refresh to retry.`))
  }, [])

  if (loadError) {
    return (
      <div className="flex h-full items-center justify-center p-6 text-center">
        <div className="rounded-[1rem] border border-[var(--line)] bg-[var(--glass-soft)] p-6 text-sm text-[var(--muted)]">
          {loadError}
        </div>
      </div>
    )
  }

  if (!puzzles) {
    return (
      <div className="flex h-full items-center justify-center p-6">
        <div className="text-sm text-[var(--muted)] animate-pulse">Loading puzzles...</div>
      </div>
    )
  }

  return <PuzzleTrainer {...props} puzzles={puzzles} />
}

// One go at one puzzle. Always a new object, so replaying the same puzzle resets the board too.
interface Round {
  puzzle: Puzzle
  startedAt: number
}

function newRound(puzzle: Puzzle | undefined): Round | null {
  return puzzle ? { puzzle, startedAt: Date.now() } : null
}

function PuzzleTrainer({ puzzles, flipped, onFlip, initialPuzzleId }: PuzzleTabProps & { puzzles: Puzzle[] }) {
  const [filter, setFilter] = useState(loadPuzzleFilter)
  const [solved, setSolved] = useState<Record<string, boolean>>(() => {
    try { return JSON.parse(localStorage.getItem(SOLVED_KEY) || '{}') } catch { return {} }
  })
  // null when no puzzle matches the filter
  const [round, setRound] = useState(() => newRound(
    puzzles.find(p => p.id === initialPuzzleId) ?? pickPuzzle(filterPuzzles(puzzles, filter), solved),
  ))
  const [chess] = useState(() => new Chess())
  const [fen, setFen] = useState(chess.fen())
  const [status, setStatus] = useState<PuzzleStatus>('playing')
  const [moveIndex, setMoveIndex] = useState(0)
  const [lastMove, setLastMove] = useState<{ from: Square; to: Square } | null>(null)
  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null)
  const [feedback, setFeedback] = useState<string>('')
  // The pending board change (setup move, opponent reply or wrong-move undo). Only one is
  // ever due at a time, and it must not outlive its round or it would alter the next board.
  const boardTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  // History record of this round; null until the player moves or asks for a hint.
  const attempt = useRef<PuzzleAttempt | null>(null)

  const currentPuzzle = round?.puzzle ?? null
  const matching = useMemo(() => filterPuzzles(puzzles, filter), [puzzles, filter])
  const themes = useMemo(() => trainingThemes(puzzles), [puzzles])

  const solutionMoves = useMemo(() => currentPuzzle?.moves.split(' ') ?? [], [currentPuzzle])
  // The first move in the list is the opponent's setup; user plays moves at odd indices.
  const userColor: 'w' | 'b' = useMemo(() => {
    if (!currentPuzzle) return 'w'
    // FEN side-to-move is the opponent (they make the first move); user is the OTHER color.
    const sideToMove = currentPuzzle.fen.split(' ')[1] as 'w' | 'b'
    return sideToMove === 'w' ? 'b' : 'w'
  }, [currentPuzzle])

  // Load puzzle into the board
  useEffect(() => {
    if (!round) return
    chess.load(round.puzzle.fen)
    setFen(chess.fen())
    setMoveIndex(0)
    setStatus('playing')
    setLastMove(null)
    setSelectedSquare(null)
    setFeedback('')

    // Auto-play opponent's setup move after a short pause
    boardTimer.current = setTimeout(() => {
      const move = applyUci(chess, solutionMoves[0])
      if (move) {
        setFen(chess.fen())
        setLastMove({ from: move.from as Square, to: move.to as Square })
        setMoveIndex(1)
        setFeedback(`${userColor === 'w' ? 'White' : 'Black'} to move`)
      }
    }, 600)

    return () => clearTimeout(boardTimer.current)
  }, [round, chess, solutionMoves, userColor])

  const recordAttempt = useCallback((change: Partial<PuzzleAttempt>) => {
    if (!round) return
    const { puzzle, startedAt } = round
    attempt.current = {
      ...(attempt.current ?? {
        id: crypto.randomUUID(),
        puzzleId: puzzle.id,
        rating: puzzle.rating,
        themes: puzzle.themes,
        startedAt,
        endedAt: null,
        outcome: 'in-progress',
        wrongMoves: [],
        hints: 0,
      }),
      ...change,
      updatedAt: Date.now(),
    }
    savePuzzleAttempt(attempt.current)
  }, [round])

  const handleMove = useCallback((from: Square, to: Square, promotion?: string): boolean => {
    if (status !== 'playing' || !currentPuzzle) return false
    if (chess.turn() !== userColor) return false

    const expectedUci = solutionMoves[moveIndex]
    if (!expectedUci) return false

    const userUci = `${from}${to}${promotion ?? ''}`
    // Lichess solutions accept any move that reaches mate when the position is mate-in-one,
    // but for simplicity here we require the exact UCI match.
    if (userUci !== expectedUci && !sameDestinationMate(chess, from, to, promotion)) {
      // Wrong move — animate the attempt, then revert
      const attempted = applyUci(chess, userUci)
      if (attempted) {
        setFen(chess.fen())
        setLastMove({ from: attempted.from as Square, to: attempted.to as Square })
        setFeedback('Not the right move. Try again.')
        recordAttempt({ wrongMoves: [...(attempt.current?.wrongMoves ?? []), userUci] })
        boardTimer.current = setTimeout(() => {
          chess.undo()
          setFen(chess.fen())
          setLastMove(null)
        }, 700)
      }
      return false
    }

    // Correct move
    const userMove = applyUci(chess, userUci)
    if (!userMove) return false
    setFen(chess.fen())
    setLastMove({ from: userMove.from as Square, to: userMove.to as Square })
    setSelectedSquare(null)

    const nextIdx = moveIndex + 1
    if (nextIdx >= solutionMoves.length) {
      // Solved!
      setStatus('solved')
      setFeedback(`Solved! Rating ${currentPuzzle.rating}.`)
      const next = { ...solved, [currentPuzzle.id]: true }
      setSolved(next)
      try { localStorage.setItem(SOLVED_KEY, JSON.stringify(next)) } catch { /* ignore */ }
      recordAttempt({ outcome: 'solved', endedAt: Date.now() })
      return true
    }

    recordAttempt({})

    // Auto-play opponent's reply
    boardTimer.current = setTimeout(() => {
      const reply = solutionMoves[nextIdx]
      const replyMove = applyUci(chess, reply)
      if (replyMove) {
        setFen(chess.fen())
        setLastMove({ from: replyMove.from as Square, to: replyMove.to as Square })
        setMoveIndex(nextIdx + 1)
        setFeedback(`${userColor === 'w' ? 'White' : 'Black'} to move`)
      }
    }, 400)

    setMoveIndex(nextIdx)
    return true
  }, [chess, currentPuzzle, moveIndex, solutionMoves, status, userColor, solved, recordAttempt])

  const startRound = (candidates: Puzzle[]) => {
    if (attempt.current?.outcome === 'in-progress') {
      recordAttempt({ outcome: 'skipped', endedAt: Date.now() })
    }
    attempt.current = null
    setRound(newRound(pickPuzzle(candidates, solved, currentPuzzle?.id)))
  }

  const changeFilter = (next: PuzzleFilter) => {
    setFilter(next)
    savePuzzleFilter(next)
    startRound(filterPuzzles(puzzles, next))
  }

  // False while a setup move, reply or wrong-move undo is still pending
  const canMove = currentPuzzle !== null && status === 'playing' && fen.split(' ')[1] === userColor

  const showHint = () => {
    const from = solutionMoves[moveIndex].slice(0, 2) as Square
    setSelectedSquare(from)
    setFeedback(`Hint: move the piece on ${from}.`)
    recordAttempt({ hints: (attempt.current?.hints ?? 0) + 1 })
  }

  const filterName = [
    PUZZLE_BANDS.find(b => b.id === filter.band)?.label,
    filter.theme !== 'all' && themeName(filter.theme),
  ].filter(Boolean).join(' · ')

  return (
    <div className="flex flex-col gap-1 landscape:flex-row landscape:gap-3 lg:flex-row lg:gap-6 h-full overflow-hidden">
      <div className="flex flex-col gap-1 lg:gap-2 landscape:w-[min(55%,560px)] lg:w-[min(60%,560px)] min-h-0 shrink-0">
        <div className="flex items-center gap-2 px-1">
          <span className="text-xs font-semibold text-[var(--ink)] lg:text-sm">
            {currentPuzzle ? `Puzzle #${currentPuzzle.id} · Rating ${currentPuzzle.rating}` : 'No puzzle'}
          </span>
        </div>

        <div className="flex-1 min-h-0">
          {round ? (
            // Keyed so a drag or promotion choice in progress never carries over to the next puzzle
            <Board
              key={round.startedAt}
              chess={chess}
              flipped={flipped !== (userColor === 'b')}
              playerColor={userColor}
              onMove={handleMove}
              lastMove={lastMove}
              selectedSquare={selectedSquare}
              onSquareClick={(sq) => setSelectedSquare(sq)}
            />
          ) : (
            <div className="rounded-[1rem] border border-[var(--line)] bg-[var(--glass-soft)] p-6 text-center text-sm text-[var(--muted)]">
              No puzzles match this difficulty and theme. Try another combination.
            </div>
          )}
        </div>

        {round && <div className="flex items-center gap-2 px-1">
          <span className="text-xs font-semibold text-[var(--ink)] lg:text-sm">
            You ({userColor === 'w' ? 'White' : 'Black'})
          </span>
          {status === 'solved' && (
            <span className="ml-1 rounded-full bg-[var(--success)]/15 px-2 py-0.5 text-[0.6rem] font-bold uppercase tracking-wider text-[var(--success)]">
              Solved
            </span>
          )}
        </div>}

        <div suppressHydrationWarning>
          {/* Used by /qa to inspect fen — no UX impact */}
          <span className="sr-only" data-fen={fen} />
        </div>
      </div>

      <div className="flex flex-col gap-1.5 lg:gap-3 flex-1 lg:min-w-[240px] min-h-0 min-w-0 overflow-y-auto">
        <PuzzleFilters filter={filter} themes={themes} onChange={changeFilter} />

        <div className="flex gap-1.5 overflow-x-auto shrink-0">
          <ActionButton onClick={() => startRound(matching)} disabled={matching.length === 0}>Next Puzzle</ActionButton>
          <ActionButton onClick={showHint} disabled={!canMove}>Hint</ActionButton>
          <ActionButton onClick={onFlip}>Flip</ActionButton>
        </div>

        {round && feedback && (
          <div className={`rounded-[0.75rem] border px-3 py-2 text-sm ${
            status === 'solved'
              ? 'border-[var(--success)]/40 bg-[var(--success)]/10 text-[var(--success)]'
              : 'border-[var(--line)] bg-[var(--glass-soft)] text-[var(--ink)]'
          }`}>
            {feedback}
          </div>
        )}

        {currentPuzzle && <div className="rounded-[1rem] border border-[var(--line)] bg-[var(--glass-soft)] p-3 text-xs text-[var(--muted)]">
          <div className="mb-1 font-bold uppercase tracking-[0.15em] text-[var(--muted)]">Themes</div>
          <div className="flex flex-wrap gap-1.5">
            {currentPuzzle.themes.map(t => (
              <span key={t} className="rounded-full bg-[var(--glass)] px-2 py-0.5 text-[0.65rem] text-[var(--ink)]">
                {themeName(t)}
              </span>
            ))}
          </div>
        </div>}

        <div className="rounded-[1rem] border border-[var(--line)] bg-[var(--glass-soft)] p-3 text-xs text-[var(--muted)]">
          <div className="mb-1 font-bold uppercase tracking-[0.15em]">Progress</div>
          {filterName && <ProgressRow label={filterName} puzzles={matching} solved={solved} />}
          <ProgressRow label="All puzzles" puzzles={puzzles} solved={solved} />
        </div>

        <div className="text-[0.65rem] text-[var(--muted)]">
          Puzzles from <a href="https://database.lichess.org/#puzzles" target="_blank" rel="noopener" className="underline">Lichess</a> (CC0).
        </div>
      </div>
    </div>
  )
}

function ProgressRow({ label, puzzles, solved }: { label: string; puzzles: Puzzle[]; solved: Record<string, boolean> }) {
  const solvedCount = puzzles.filter(p => solved[p.id]).length
  return (
    <div className="mt-2">
      <div className="flex items-center justify-between gap-2">
        <span>{label}</span>
        <span className="text-[var(--ink)]">{solvedCount} / {puzzles.length}</span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-[var(--glass)]">
        <div
          className="h-full bg-[var(--accent)] transition-all"
          style={{ width: `${puzzles.length && (solvedCount / puzzles.length) * 100}%` }}
        />
      </div>
    </div>
  )
}

function ActionButton({ children, onClick, disabled }: { children: React.ReactNode; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      className="rounded-[0.75rem] border border-[var(--line)] bg-[var(--glass)] px-3 min-h-[2.75rem] min-w-[2.75rem] text-xs font-semibold text-[var(--muted)] hover:bg-[var(--glass-hover)] hover:text-[var(--ink)] disabled:opacity-50"
      onClick={onClick}
      disabled={disabled}
    >
      {children}
    </button>
  )
}

// Apply a UCI move to a chess.js instance. Returns the Move object or null on failure.
function applyUci(chess: Chess, uci: string) {
  const from = uci.slice(0, 2)
  const to = uci.slice(2, 4)
  const promotion = uci.length > 4 ? uci[4] : undefined
  try {
    return chess.move({ from, to, promotion })
  } catch {
    return null
  }
}

// Mate-in-one tolerance: if the user's move delivers checkmate and the expected move also did,
// accept it as correct (Lichess records one specific move but mate has multiple solutions).
function sameDestinationMate(chess: Chess, from: Square, to: Square, promotion?: string): boolean {
  const before = chess.fen()
  try {
    const m = chess.move({ from, to, promotion })
    if (!m) return false
    const isMate = chess.isCheckmate()
    chess.load(before)
    return isMate
  } catch {
    chess.load(before)
    return false
  }
}

