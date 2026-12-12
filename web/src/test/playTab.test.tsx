import 'fake-indexeddb/auto'
import { StrictMode, useState } from 'react'
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup, act } from '@testing-library/react'
import { Chess } from 'chess.js'
import { PlayTab } from '../components/PlayTab.tsx'
import { SAVE_KEY } from '../services/playPersistence.ts'
import { loadSettings, type Settings } from '../services/settings.ts'

type VoiceHandlers = { onResult: (text: string) => void; onError: (error: string) => void }
const voice = vi.hoisted(() => ({ handlers: null as unknown, stop: vi.fn(), speak: vi.fn() }))
vi.mock('../services/speech.ts', () => {
  return {
    speech: {
      isListening: false,
      subscribe: () => () => {},
      speak: voice.speak,
      startListening: (handlers: unknown) => { voice.handlers = handlers },
      stopListening: voice.stop,
    },
  }
})
// The engine plays its first legal move.
vi.mock('../services/engine.ts', async (importOriginal) => ({
  ...await importOriginal<typeof import('../services/engine.ts')>(),
  findBestMove: (chess: Chess) => chess.moves({ verbose: true })[0],
}))

function Game({ initial }: { initial: Partial<Settings> }) {
  const [settings, setSettings] = useState<Settings>({ ...loadSettings(), difficulty: 1, showCoaching: false, ...initial })
  return <PlayTab settings={settings} updateSettings={patch => setSettings(s => ({ ...s, ...patch }))} />
}
function open(moves: string[], settings: Partial<Settings> = {}) {
  const saved = new Chess()
  for (const m of moves) saved.move(m)
  localStorage.setItem(SAVE_KEY, JSON.stringify({
    pgn: saved.pgn(), analyses: {}, gameStatus: 'playing', playerColor: settings.playerColor ?? 'w', savedAt: 0,
  }))
  return render(<StrictMode><Game initial={settings} /></StrictMode>)
}
const saved = () => {
  const chess = new Chess()
  chess.loadPgn(JSON.parse(localStorage.getItem(SAVE_KEY) ?? '{"pgn":""}').pgn)
  return chess.history()
}
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
const wait = (ms: number) => act(() => new Promise(r => setTimeout(r, ms)))
const say = (text: string) => act(async () => (voice.handlers as VoiceHandlers).onResult(text))
function square(name: string) {
  const index = (8 - Number(name[1])) * 8 + 'abcdefgh'.indexOf(name[0])
  return [...document.querySelectorAll('svg.chess-board > g')[index].querySelectorAll('rect')].at(-1)!
}
function drag(from: string, to: string) {
  const board = document.querySelector('svg.chess-board')!
  board.getBoundingClientRect = () => ({ left: 0, top: 0, width: 800, height: 800 }) as DOMRect
  const at = (name: string) => ({ clientX: 'abcdefgh'.indexOf(name[0]) * 100 + 50, clientY: (8 - Number(name[1])) * 100 + 50 })
  fireEvent.pointerDown(square(from), at(from))
  fireEvent.pointerMove(board, at(to))
  fireEvent.pointerMove(board, at(to))
  fireEvent.pointerUp(board, at(to))
}

afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.clearAllMocks()
})

describe('undo', () => {
  it('takes back only the player\'s move while the engine is thinking', async () => {
    open(['e4', 'e5', 'Nf3'])
    click('Undo')
    expect(saved()).toEqual(['e4', 'e5'])
    await wait(600)
    expect(saved()).toEqual(['e4', 'e5'])
  })

  it('takes back both moves on the player\'s turn', () => {
    open(['e4', 'e5', 'Nf3', 'Nc6'])
    click('Undo')
    expect(saved()).toEqual(['e4', 'e5'])
  })

  it('never takes back the engine\'s first move when playing black', () => {
    open(['e4'], { playerColor: 'b' })
    expect(screen.getByRole('button', { name: 'Undo' })).toBeDisabled()
  })
})

describe('ending a game', () => {
  it.each(['New Game', 'Resign', 'Black'])('asks before %s ends a game in progress', name => {
    open(['e4', 'e5'])
    click(name)
    click('Keep playing')
    expect(saved()).toEqual(['e4', 'e5'])
    expect(screen.getByRole('button', { name: 'Resign' })).toBeEnabled()
    click(name)
    click('End game')
    expect(screen.getByRole('button', { name: 'Resign' })).toBeDisabled()
  })
})

describe('reviewing a past move', () => {
  it('ends when a new game starts', () => {
    open(['e4', 'e5', 'Nf3', 'Nc6'])
    click('e5')
    expect(screen.getByText(/Reviewing move/)).toBeInTheDocument()
    click('New Game')
    click('End game')
    expect(screen.queryByText(/Reviewing move/)).toBeNull()
  })

  it('does not let pieces of the live game be moved', () => {
    open(['e4', 'e5', 'Nf3', 'Nc6'])
    click('e5')
    drag('d2', 'd4')
    expect(saved()).toHaveLength(4)
    fireEvent.click(square('d2')) // back to the live game
    expect(screen.queryByText(/Reviewing move/)).toBeNull()
    drag('d2', 'd4')
    expect(saved()).toHaveLength(5)
  })

  it('leaves the arrow keys to the difficulty menu', () => {
    open(['e4', 'e5'])
    expect(fireEvent.keyDown(screen.getByLabelText('Difficulty'), { key: 'ArrowRight' })).toBe(true)
    expect(fireEvent.keyDown(document.body, { key: 'ArrowLeft' })).toBe(false)
  })
})

it('offers a promotion only for a legal move', () => {
  const pgn = '[SetUp "1"]\n[FEN "7k/4P3/8/8/8/8/8/4K3 w - - 0 1"]\n\n*'
  localStorage.setItem(SAVE_KEY, JSON.stringify({ pgn, analyses: {}, gameStatus: 'playing', playerColor: 'w', savedAt: 0 }))
  render(<Game initial={{}} />)
  const groups = () => document.querySelectorAll('svg.chess-board > g').length
  const before = groups()
  drag('e7', 'a8')
  expect(groups()).toBe(before)
  drag('e7', 'e8')
  expect(groups()).toBe(before + 1)
})

it('stays silent when the player leaves during the engine\'s turn', async () => {
  const { unmount } = open(['e4', 'e5', 'Nf3'])
  await screen.findByText('Thinking...')
  unmount()
  voice.speak.mockClear()
  await wait(400)
  expect(voice.speak).not.toHaveBeenCalled()
})

describe('voice', () => {
  it('moves for the player only, on every turn', async () => {
    open(['e4'], { playerColor: 'b', microphone: true })
    await say('e5')
    expect(saved()).toEqual(['e4', 'e5'])
    await say('d4') // legal for the engine, whose turn it is
    expect(saved()).toEqual(['e4', 'e5'])
    await waitFor(() => expect(saved()).toHaveLength(3))
    await say('d6')
    expect(saved()).toHaveLength(4)
  })

  it('stops when the player leaves', () => {
    const { unmount } = open(['e4', 'e5'], { microphone: true })
    voice.stop.mockClear()
    unmount()
    expect(voice.stop).toHaveBeenCalled()
  })

  it('turns the microphone off and says why when it cannot be used', async () => {
    open(['e4', 'e5'], { microphone: true })
    await act(async () => (voice.handlers as VoiceHandlers).onError('not-allowed'))
    expect(screen.getByRole('button', { name: 'Voice', pressed: false })).toBeInTheDocument()
    expect(screen.getByText(/microphone/i)).toBeInTheDocument()
  })
})
