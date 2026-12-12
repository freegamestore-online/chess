import { useMemo, useState } from 'react'
import { Chess } from 'chess.js'
import { GameConfirm } from '@freegamestore/games'
import { ArrowLeft, ChevronFirst, ChevronLast, ChevronLeft, ChevronRight } from 'lucide-react'
import { previewBestMove, type BestMovePreview } from '../services/analysis.ts'
import { formatDate } from '../services/format.ts'
import type { GameRecord } from '../services/history.ts'
import { gameRecordPgn, replayMoves } from '../services/pgn.ts'
import { DIFFICULTY_LABELS } from '../types.ts'
import { Board } from './Board.tsx'
import { CopyPgnButton } from './CopyPgnButton.tsx'
import { GameSummary } from './GameSummary.tsx'
import { MoveList } from './MoveList.tsx'
import { ResultBadge } from './ResultBadge.tsx'

const START = -1

export function HistoryGame({ game, onBack, onDelete }: { game: GameRecord; onBack: () => void; onDelete: () => void }) {
  const moves = useMemo(() => replayMoves(game.moves).history({ verbose: true }), [game.moves])
  const last = moves.length - 1
  // Index of the move whose outcome is on the board, or START for the initial position
  const [index, setIndex] = useState(last)
  const [alternative, setAlternative] = useState<BestMovePreview | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const goTo = (i: number) => {
    setIndex(i)
    setAlternative(null)
  }
  const move = index === START ? null : moves[index]
  const chess = useMemo(() => new Chess(move?.after), [move])
  const note = game.analyses[index]

  return (
    <div className="flex h-full flex-col gap-2 overflow-hidden p-2 [--around-board:13rem] landscape:flex-row landscape:gap-3 landscape:py-1 landscape:[--around-board:6.5rem]">
      <div className="flex shrink-0 flex-col gap-1 landscape:gap-0.5 landscape:w-[min(55%,560px)] landscape:overflow-y-auto">
        <button
          type="button"
          onClick={onBack}
          className="flex min-h-[2.75rem] items-center gap-1.5 self-start rounded-[0.75rem] px-2 text-sm font-semibold text-[var(--muted)] hover:text-[var(--ink)]"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={1.7} /> All games
        </button>
        {/* The game is over: the pieces are only there to look at. */}
        <div className="pointer-events-none">
          <Board
            chess={chess}
            flipped={game.playerColor === 'b'}
            playerColor={game.playerColor}
            onMove={() => false}
            lastMove={alternative ? null : move}
            previewFen={alternative?.fen}
            previewArrow={alternative && { from: alternative.bestFrom, to: alternative.bestTo }}
          />
        </div>
        <div className="flex items-center justify-between gap-1">
          <StepButton label="First position" onClick={() => goTo(START)} disabled={index === START}><ChevronFirst className="h-5 w-5" /></StepButton>
          <StepButton label="Previous move" onClick={() => goTo(index - 1)} disabled={index === START}><ChevronLeft className="h-5 w-5" /></StepButton>
          <span className="flex-1 text-center text-sm font-semibold text-[var(--ink)]" aria-live="polite">
            {move ? `${Math.floor(index / 2) + 1}${index % 2 === 0 ? '.' : '…'} ${move.san}` : 'Start'}
          </span>
          <StepButton label="Next move" onClick={() => goTo(index + 1)} disabled={index === last}><ChevronRight className="h-5 w-5" /></StepButton>
          <StepButton label="Last move" onClick={() => goTo(last)} disabled={index === last}><ChevronLast className="h-5 w-5" /></StepButton>
        </div>
      </div>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2 overflow-y-auto">
        {note && (
          <div className="rounded-[0.75rem] border border-[var(--line)] bg-[var(--glass-soft)] px-3 py-2 text-sm text-[var(--ink)]">
            {note.explanation}
          </div>
        )}

        <div className="px-1 text-xs text-[var(--muted)]">
          <div className="flex flex-wrap items-center gap-x-2 text-sm font-semibold text-[var(--ink)]">
            <ResultBadge result={game.result} />
            Level {game.difficulty} · {DIFFICULTY_LABELS[game.difficulty]}
          </div>
          {formatDate(game.startedAt)} · {game.playerColor === 'w' ? 'White' : 'Black'}
          {game.opening && ` · ${game.opening}`}
          {` · Undos ${game.undos} · Hints ${game.hints}`}
        </div>

        <GameSummary analyses={game.analyses} history={game.moves} playerColor={game.playerColor} onReviewMove={goTo} />

        <div className="rounded-[1rem] border border-[var(--line)] bg-[var(--glass-soft)] p-3">
          <MoveList
            history={moves.map(m => m.san)}
            analyses={game.analyses}
            activeReviewMove={index}
            activeAlternative={alternative ? index : null}
            onJumpToMove={goTo}
            onShowAlternative={(i, analysis) => {
              const hide = alternative !== null && i === index
              setIndex(i)
              setAlternative(hide ? null : previewBestMove(moves[i].before, analysis))
            }}
          />
        </div>

        <div className="flex gap-2">
          <CopyPgnButton getPgn={() => gameRecordPgn(game)} />
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className="min-h-[2.75rem] rounded-[0.75rem] border border-[var(--line)] bg-[var(--glass)] px-3 text-xs font-semibold text-[var(--error)] hover:bg-[var(--glass-hover)]"
          >
            Delete game
          </button>
        </div>
      </div>

      <GameConfirm
        open={confirmDelete}
        title="Delete this game?"
        message="It will be removed from your history on this device."
        confirmLabel="Delete"
        variant="danger"
        onConfirm={onDelete}
        onCancel={() => setConfirmDelete(false)}
      />
    </div>
  )
}

function StepButton({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      className="flex min-h-[2.75rem] min-w-[2.75rem] items-center justify-center rounded-[0.75rem] border border-[var(--line)] bg-[var(--glass)] text-[var(--muted)] hover:bg-[var(--glass-hover)] hover:text-[var(--ink)] disabled:opacity-30"
    >
      {children}
    </button>
  )
}
