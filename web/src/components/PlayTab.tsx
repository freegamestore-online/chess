import { useState, useCallback, useEffect, useEffectEvent, useRef } from 'react'
import { Chess, type Square } from 'chess.js'
import { Board } from './Board.tsx'
import { MoveList } from './MoveList.tsx'
import { EvalBar } from './EvalBar.tsx'
import { PlayerRow } from './PlayerRow.tsx'
import { GameControls } from './GameControls.tsx'
import { DifficultyColorPicker } from './DifficultyColorPicker.tsx'
import { GameOverBanner } from './GameOverBanner.tsx'
import { GameSummary } from './GameSummary.tsx'
import { CopyPgnButton } from './CopyPgnButton.tsx'
import { VoiceInstructions } from './VoiceInstructions.tsx'
import { findBestMove, evaluatePosition, findBestMoveSF, evaluatePositionSF, isStockfishLevel } from '../services/engine.ts'
import { stockfish } from '../services/stockfish.ts'
import { analyzePlayerMove, describeMoveSpoken, getPositionAdvice, previewBestMove, type BestMovePreview } from '../services/analysis.ts'
import { parseVoiceMove } from '../services/voiceMoves.ts'
import { findOpening } from '../services/openings.ts'
import { gameRecordPgn } from '../services/pgn.ts'
import { computeInitialPlayState, newGame } from '../services/playPersistence.ts'
import { gameResult, useGameRecorder } from '../services/gameRecorder.ts'
import { playSoundForMove } from '../services/sounds.ts'
import { speech } from '../services/speech.ts'
import { GameConfirm, useSound } from '@freegamestore/games'
import { useVoiceInput } from '../hooks.ts'
import type { Settings } from '../services/settings.ts'
import { DIFFICULTY_LABELS, type MoveAnalysis, type GameStatus } from '../types.ts'

interface PlayTabProps {
  settings: Settings
  updateSettings: (patch: Partial<Settings>) => void
}

const VOICE_ERRORS: Record<string, string> = {
  'unsupported': "This browser doesn't support voice control.",
  'not-allowed': 'Voice control needs permission to use the microphone.',
  'audio-capture': 'No microphone was found.',
  'network': 'Voice control needs an internet connection in this browser.',
}

export function PlayTab({ settings, updateSettings }: PlayTabProps) {
  const { muted } = useSound()
  const [initial] = useState(() => computeInitialPlayState(settings.playerColor))
  const [chess] = useState(initial.chess)
  const [fen, setFen] = useState(initial.fen)
  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null)
  const [analyses, setAnalyses] = useState<Record<number, MoveAnalysis>>(initial.analyses)
  const [alternativePreview, setAlternativePreview] = useState<(BestMovePreview & { moveIndex: number }) | null>(null)
  // Review mode: null = live game, number = show position after move N
  const [reviewMoveIndex, setReviewMoveIndex] = useState<number | null>(null)
  const [coaching, setCoaching] = useState<string | null>(null)
  const [gameStatus, setGameStatus] = useState<GameStatus>(initial.gameStatus)
  const [game, setGame] = useState(initial.game)
  const [thinking, setThinking] = useState(false)
  const [evaluation, setEvaluation] = useState(0)
  const [pendingEnd, setPendingEnd] = useState<{ title: string; action: () => void } | null>(null)
  const [heardText, setHeardText] = useState('')
  const [sfReady, setSfReady] = useState(stockfish.ready)
  // Bumped whenever the position is changed outside normal play (new game, undo, resign)
  // so an engine search that was started on the old position is discarded.
  const positionGenRef = useRef(0)
  // Bumped only by a new game: an undo leaves the analyses of earlier moves valid.
  const gameGenRef = useRef(0)

  const playerColor = settings.playerColor
  const isPlayerTurn = chess.turn() === playerColor && gameStatus === 'playing'

  // Lazily load Stockfish when difficulty 3+
  useEffect(() => {
    if (isStockfishLevel(settings.difficulty)) stockfish.init().then(setSfReady)
  }, [settings.difficulty])

  // Searches still running when the player leaves this screen must not play or speak.
  useEffect(() => () => {
    positionGenRef.current++
    gameGenRef.current++
  }, [])

  const say = useCallback((text: string) => {
    if (!muted) speech.speak(text)
  }, [muted])

  // Evaluate position whenever it changes (skip while engine is thinking)
  useEffect(() => {
    if (thinking) return
    if (sfReady) {
      let cancelled = false
      evaluatePositionSF(chess).then(v => { if (!cancelled) setEvaluation(v) })
      return () => { cancelled = true }
    } else {
      setEvaluation(evaluatePosition(chess))
    }
  }, [fen, chess, sfReady, thinking])

  const recordRef = useGameRecorder(
    { chess, fen, analyses, gameStatus, playerColor, difficulty: settings.difficulty, game },
    initial.record,
  )

  // Leave the review or preview of another position
  const showLiveBoard = () => {
    setReviewMoveIndex(null)
    setAlternativePreview(null)
  }

  const updateGameStatus = useCallback(() => {
    if (chess.isCheckmate()) {
      setGameStatus('checkmate')
      say(chess.turn() === playerColor ? 'Checkmate. You lost.' : 'Checkmate! You win!')
    } else if (chess.isStalemate()) {
      setGameStatus('stalemate')
      say("Stalemate! It's a draw.")
    } else if (chess.isDraw()) {
      setGameStatus('draw')
      say('Draw!')
    }
  }, [chess, playerColor, say])

  const makeEngineMove = useCallback(async () => {
    if (chess.isGameOver() || chess.turn() === playerColor) return

    const gen = positionGenRef.current
    setThinking(true)
    try {
      // Small delay so UI shows "Thinking..."
      await new Promise(r => setTimeout(r, 100))
      if (gen !== positionGenRef.current) return

      const move = isStockfishLevel(settings.difficulty) && await stockfish.init()
        ? await findBestMoveSF(chess, settings.difficulty)
        : findBestMove(chess, settings.difficulty)

      // The board was reset or undone while searching: this move is for a stale position.
      if (!move || gen !== positionGenRef.current) return

      const played = chess.move(move)
      setFen(chess.fen())
      setSelectedSquare(null)
      playSoundForMove(played, muted)
      say(describeMoveSpoken(played.san, played.color))
      if (settings.showCoaching) setCoaching(getPositionAdvice(chess))

      updateGameStatus()
    } finally {
      setThinking(false)
    }
  }, [chess, playerColor, settings.difficulty, muted, say, settings.showCoaching, updateGameStatus])

  // After state change, check if engine should move
  useEffect(() => {
    if (gameStatus !== 'playing') return
    if (chess.turn() !== playerColor && !thinking) {
      const timer = setTimeout(makeEngineMove, 300)
      return () => clearTimeout(timer)
    }
  }, [fen, gameStatus, chess, playerColor, thinking, makeEngineMove])

  const handleMove = (from: Square, to: Square, promotion?: string): boolean => {
    if (!isPlayerTurn) return false

    const moveBefore = chess.fen()
    try {
      const move = chess.move({ from, to, promotion })
      const moveIndex = chess.history().length - 1
      setFen(chess.fen())
      setSelectedSquare(null)
      showLiveBoard()
      playSoundForMove(move, muted)
      updateGameStatus()

      // Analyze async (don't block the move)
      if (settings.showCoaching) {
        const tempChess = new Chess(moveBefore)
        const gameGen = gameGenRef.current
        analyzePlayerMove(tempChess, move.san, playerColor, settings.difficulty).then(analysis => {
          // Drop it if this move is no longer on the board (new game, or taken back).
          const played = chess.history({ verbose: true })[moveIndex]
          if (gameGen !== gameGenRef.current || played?.before !== moveBefore || played.san !== move.san) return
          setAnalyses(prev => ({ ...prev, [moveIndex]: analysis }))
          if (analysis.category !== 'good') say(analysis.explanation)
        })
      }

      return true
    } catch {
      return false
    }
  }

  const resetGame = () => {
    positionGenRef.current++
    gameGenRef.current++
    chess.reset()
    setGame(newGame())
    setFen(chess.fen())
    setSelectedSquare(null)
    setAnalyses({})
    showLiveBoard()
    setCoaching(null)
    setGameStatus('playing')
    setHeardText('')
    say('New game started.')
  }

  const moves = chess.history({ verbose: true })
  const history = moves.map(m => m.san)
  // Back to the player's previous turn: their move and, if it was already played, the reply.
  const undoCount = chess.turn() === playerColor ? 2 : 1
  const canUndo = history.length >= undoCount

  const undo = () => {
    positionGenRef.current++
    for (let i = 0; i < undoCount; i++) chess.undo()
    const left = chess.history().length
    setGame(g => ({ ...g, undos: g.undos + 1 }))
    setFen(chess.fen())
    setSelectedSquare(null)
    setAnalyses(prev => Object.fromEntries(Object.entries(prev).filter(([index]) => Number(index) < left)))
    showLiveBoard()
    setCoaching(null)
    setGameStatus('playing')
  }

  const resign = () => {
    positionGenRef.current++
    setGameStatus('resigned')
    say('You resigned.')
  }
  const inProgress = gameStatus === 'playing' && history.length > 0
  // A game the player has moved in is easily ended by a stray tap, so ask first.
  const confirmEnd = (title: string, action: () => void) => {
    if (inProgress && history.length >= (playerColor === 'w' ? 1 : 2)) setPendingEnd({ title, action })
    else action()
  }

  const handleVoice = (text: string) => {
    setHeardText(text)
    const command = parseVoiceMove(text, chess)
    if (command === '__undo__') {
      if (!canUndo) return
      undo()
      setCoaching('Took back the last move.')
      say('Move taken back.')
    } else if (command === '__resign__') {
      if (inProgress) resign()
    } else if (command === '__new_game__') {
      resetGame()
    } else if (!command) {
      setCoaching(`Didn't understand "${text}". Try saying a move like "e4" or "knight f3".`)
    } else if (isPlayerTurn) {
      const { from, to, promotion } = chess.moves({ verbose: true }).find(m => m.san === command)!
      handleMove(from, to, promotion)
      if (!settings.showCoaching) say(describeMoveSpoken(command, playerColor))
    }
  }

  const isListening = useVoiceInput(settings.microphone && gameStatus === 'playing', {
    onResult: handleVoice,
    onInterim: setHeardText,
    onError: (error) => {
      updateSettings({ microphone: false })
      setCoaching(VOICE_ERRORS[error] ?? `Voice control stopped (${error}).`)
    },
  })

  const [hintArrow, setHintArrow] = useState<{ from: Square; to: Square } | null>(null)
  const [hintLoading, setHintLoading] = useState(false)
  const requestHint = async () => {
    setHintLoading(true)
    const gen = positionGenRef.current
    try {
      // Prefer Stockfish for stronger hints; fall back to minimax.
      const move = stockfish.ready
        ? await findBestMoveSF(chess, 10)
        : findBestMove(chess, 3)
      if (move && gen === positionGenRef.current) {
        setHintArrow({ from: move.from, to: move.to })
        setGame(g => ({ ...g, hints: g.hints + 1 }))
      }
    } finally {
      setHintLoading(false)
    }
  }

  // Any change in board position clears the hint arrow.
  useEffect(() => { setHintArrow(null) }, [fen])

  const boardFlipped = settings.boardFlipped !== (playerColor === 'b')
  const opening = findOpening(history)

  const inReview = reviewMoveIndex !== null
  const reviewMove = (index: number) => {
    setAlternativePreview(null)
    setReviewMoveIndex(index)
  }
  const stepBack = () => reviewMove(inReview ? Math.max(0, reviewMoveIndex - 1) : history.length - 1)
  const stepForward = () => {
    if (inReview && reviewMoveIndex < history.length - 1) reviewMove(reviewMoveIndex + 1)
    else showLiveBoard()
  }

  // Arrow keys step through the moves; Escape returns to the live game.
  const handleKey = useEffectEvent((e: KeyboardEvent) => {
    if (history.length === 0) return
    if (e.target instanceof Element && e.target.closest('input, select, textarea')) return
    if (e.key === 'ArrowLeft') stepBack()
    else if (e.key === 'ArrowRight') stepForward()
    else if (e.key === 'Escape' && inReview) showLiveBoard()
    else return
    e.preventDefault()
  })
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => handleKey(e)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const opponentBadge = thinking
    ? <span className="ml-auto text-xs text-[var(--muted)] animate-pulse">Thinking...</span>
    : undefined

  const playerBadge = (
    <>
      {isPlayerTurn && !thinking && (
        <span className="ml-1 rounded-full bg-[var(--success)]/15 px-2 py-0.5 text-[0.6rem] font-bold uppercase tracking-wider text-[var(--success)]">
          Your turn
        </span>
      )}
      {settings.microphone && (
        <div className="ml-2 flex items-center gap-1">
          <div className={`h-2 w-2 rounded-full ${isListening ? 'bg-[var(--success)] pulse-ring' : 'bg-[var(--muted)]'}`} />
          <span className="text-xs text-[var(--muted)]">
            {isListening ? 'Listening' : 'Mic on'}
          </span>
        </div>
      )}
    </>
  )

  return (
    <div className="flex flex-col gap-1.5 landscape:flex-row landscape:gap-3 lg:flex-row lg:gap-6 h-full overflow-hidden px-1.5 pt-1 lg:px-4 lg:pt-2 [--around-board:10rem] landscape:[--around-board:4.5rem] lg:[--around-board:5.5rem]">
      {/* Board area */}
      <div className="flex flex-col gap-1 lg:gap-2 landscape:w-[min(55%,560px)] lg:w-[min(60%,560px)] min-h-0 shrink-0">
        <PlayerRow
          variant="opponent"
          kingGlyph={playerColor === 'w' ? '\u265A' : '\u2654'}
          label={`Engine (${DIFFICULTY_LABELS[settings.difficulty]})`}
          right={opponentBadge}
        />

        <div className="flex justify-center gap-1.5">
          {settings.showEvalBar && <EvalBar evaluation={evaluation} flipped={boardFlipped} />}
          <div className="flex-1 min-w-0 max-w-[calc(100cqh-var(--around-board))]">
            <Board
              chess={chess}
              flipped={boardFlipped}
              playerColor={playerColor}
              onMove={handleMove}
              lastMove={alternativePreview ? null : moves.at(reviewMoveIndex ?? -1)}
              selectedSquare={(inReview || alternativePreview) ? null : selectedSquare}
              onSquareClick={(sq) => { showLiveBoard(); setSelectedSquare(sq) }}
              previewFen={alternativePreview ? alternativePreview.fen : inReview ? moves[reviewMoveIndex].after : null}
              previewArrow={alternativePreview && { from: alternativePreview.bestFrom, to: alternativePreview.bestTo }}
              previewLabel={inReview ? `Move ${Math.floor(reviewMoveIndex / 2) + 1}${reviewMoveIndex % 2 === 0 ? '' : '...'}` : undefined}
              liveArrow={!inReview && !alternativePreview ? hintArrow : null}
            />
          </div>
        </div>

        <PlayerRow
          variant="player"
          kingGlyph={playerColor === 'w' ? '\u2654' : '\u265A'}
          label="You"
          right={playerBadge}
        />

        {settings.microphone && heardText && (
          <div className="rounded-[0.75rem] border border-[var(--line)] bg-[var(--glass-soft)] px-3 py-2 text-sm text-[var(--muted)]">
            Heard: "{heardText}"
          </div>
        )}
      </div>

      {/* Sidebar: moves, coaching, controls */}
      <div className="flex flex-col gap-1.5 lg:gap-3 flex-1 lg:min-w-[240px] min-h-0 min-w-0 overflow-y-auto pb-2">
        <GameControls
          onNewGame={() => confirmEnd('Start a new game?', resetGame)}
          onUndo={undo}
          canUndo={canUndo}
          onFlip={() => updateSettings({ boardFlipped: !settings.boardFlipped })}
          onResign={() => confirmEnd('Resign this game?', resign)}
          canResign={inProgress}
          onHint={requestHint}
          canHint={isPlayerTurn}
          hintLoading={hintLoading}
          microphoneOn={settings.microphone}
          onToggleMic={() => updateSettings({ microphone: !settings.microphone })}
        />

        <DifficultyColorPicker
          difficulty={settings.difficulty}
          onDifficultyChange={(d) => updateSettings({ difficulty: d })}
          playerColor={playerColor}
          onColorChange={(c) => {
            if (c === playerColor) return
            confirmEnd(`Start a new game as ${c === 'w' ? 'White' : 'Black'}?`, () => {
              updateSettings({ playerColor: c, boardFlipped: false })
              resetGame()
            })
          }}
        />

        {coaching && gameStatus === 'playing' && (
          <div className="rounded-[0.75rem] border border-[var(--line)] bg-[var(--glass-soft)] px-3 py-2 text-sm text-[var(--ink)]">
            {coaching}
          </div>
        )}

        <GameOverBanner
          status={gameStatus}
          playerLost={gameResult(gameStatus, history.length, playerColor) === 'loss'}
          onPlayAgain={resetGame}
        />

        {gameStatus !== 'playing' && Object.keys(analyses).length > 0 && (
          <GameSummary
            analyses={analyses}
            history={history}
            playerColor={playerColor}
            onReviewMove={reviewMove}
          />
        )}

        {gameStatus !== 'playing' && history.length > 0 && (
          <CopyPgnButton getPgn={() => gameRecordPgn(recordRef.current!)} />
        )}

        <div className="rounded-[1rem] border border-[var(--line)] bg-[var(--glass-soft)] p-3">
          {opening && (
            <div className="mb-2 flex items-baseline gap-2 border-b border-[var(--line)] pb-2">
              <span className="text-[0.6rem] font-bold uppercase tracking-[0.15em] text-[var(--muted)]">Opening</span>
              <span className="text-xs font-semibold text-[var(--ink)]">{opening}</span>
            </div>
          )}
          <div className="mb-2 flex items-center justify-between">
            <div className="text-[0.6rem] font-bold uppercase tracking-[0.15em] text-[var(--muted)]">
              {inReview ? `Reviewing move ${Math.floor(reviewMoveIndex / 2) + 1}${reviewMoveIndex % 2 === 0 ? ' (white)' : ' (black)'}` : 'Moves'}
            </div>
            {history.length > 0 && (
              <div className="flex gap-0.5">
                <button
                  type="button"
                  onClick={stepBack}
                  disabled={reviewMoveIndex === 0}
                  className="rounded-[0.25rem] border border-[var(--line)] bg-[var(--glass)] px-2 py-0.5 text-xs font-mono text-[var(--muted)] hover:text-[var(--ink)] disabled:opacity-30"
                  title="Previous move"
                >‹</button>
                <button
                  type="button"
                  onClick={stepForward}
                  disabled={!inReview}
                  className="rounded-[0.25rem] border border-[var(--line)] bg-[var(--glass)] px-2 py-0.5 text-xs font-mono text-[var(--muted)] hover:text-[var(--ink)] disabled:opacity-30"
                  title="Next move"
                >›</button>
                {inReview && (
                  <button
                    type="button"
                    onClick={showLiveBoard}
                    className="rounded-[0.25rem] border border-[var(--accent)]/40 bg-[var(--accent)]/10 px-2 py-0.5 text-xs font-semibold text-[var(--accent)] hover:bg-[var(--accent)]/20"
                    title="Exit review, return to live game"
                  >Live</button>
                )}
              </div>
            )}
          </div>
          <MoveList
            history={history}
            analyses={analyses}
            activeAlternative={alternativePreview?.moveIndex ?? null}
            activeReviewMove={reviewMoveIndex}
            onJumpToMove={reviewMove}
            onShowAlternative={(moveIndex, analysis) => {
              if (alternativePreview?.moveIndex === moveIndex) {
                setAlternativePreview(null)
                return
              }
              const preview = previewBestMove(moves[moveIndex].before, analysis)
              if (!preview) return
              setReviewMoveIndex(null)
              setAlternativePreview({ moveIndex, ...preview })
            }}
          />
        </div>

        {settings.microphone && <VoiceInstructions />}
      </div>

      <GameConfirm
        open={pendingEnd !== null}
        title={pendingEnd?.title ?? ''}
        message="The game you are playing will end. You can look back at it in History."
        confirmLabel="End game"
        cancelLabel="Keep playing"
        variant="danger"
        onConfirm={() => { pendingEnd?.action(); setPendingEnd(null) }}
        onCancel={() => setPendingEnd(null)}
      />
    </div>
  )
}
