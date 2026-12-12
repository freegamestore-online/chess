import type { Difficulty, GameStatus, MoveAnalysis, PlayerColor } from '../types.ts'

// On-device record of everything played. Lives in IndexedDB because a few hundred
// analysed games outgrow localStorage. Nothing here is ever sent to a server.

const DB_NAME = 'chess-history'
const DB_VERSION = 1

export type GameResult = 'win' | 'loss' | 'draw' | 'unfinished'

export interface GameRecord {
  id: string
  startedAt: number
  updatedAt: number
  // null while the game is in progress or if it was abandoned
  endedAt: number | null
  playerColor: PlayerColor
  difficulty: Difficulty
  status: GameStatus
  result: GameResult
  moves: string[]  // SAN, in order
  analyses: Record<number, MoveAnalysis>  // keyed by index into moves
  opening: string | null
  undos: number
  hints: number
  playedMs: number  // time at the board; endedAt - startedAt would count nights between moves
}

export type PuzzleOutcome = 'solved' | 'skipped' | 'in-progress'

export interface PuzzleAttempt {
  id: string
  puzzleId: string
  rating: number
  themes: string[]
  startedAt: number
  updatedAt: number
  endedAt: number | null
  outcome: PuzzleOutcome
  wrongMoves: string[]  // UCI, in order
  hints: number
}

export interface HistoryData {
  games: GameRecord[]
  puzzleAttempts: PuzzleAttempt[]
}

type StoreName = keyof HistoryData

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function withStore<T>(
  store: StoreName,
  mode: IDBTransactionMode,
  run: (s: IDBObjectStore) => Promise<T>,
): Promise<T> {
  const open = indexedDB.open(DB_NAME, DB_VERSION)
  open.onupgradeneeded = () => {
    open.result.createObjectStore('games', { keyPath: 'id' })
    open.result.createObjectStore('puzzleAttempts', { keyPath: 'id' })
  }
  const db = await request(open)
  try {
    const tx = db.transaction(store, mode)
    const done = new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve()
      tx.onabort = () => reject(tx.error)
    })
    const [result] = await Promise.all([run(tx.objectStore(store)), done])
    return result
  } finally {
    db.close()
  }
}

let askedToPersist = false

// Saving must never interrupt play (private mode, full disk), so failures only warn.
async function save(store: StoreName, record: GameRecord | PuzzleAttempt): Promise<void> {
  try {
    await withStore(store, 'readwrite', s => request(s.put(record)))
    // Without this the browser may evict the history when the device runs low on space.
    if (!askedToPersist) {
      askedToPersist = true
      navigator.storage?.persist?.()
    }
  } catch (e) {
    console.warn('Could not save history', e)
  }
}

// Insert or replace by id: call again with the same id as the game or attempt progresses.
export const saveGame = (game: GameRecord) => save('games', game)
export const savePuzzleAttempt = (attempt: PuzzleAttempt) => save('puzzleAttempts', attempt)

async function listNewestFirst<T extends { startedAt: number }>(store: StoreName): Promise<T[]> {
  const all = await withStore(store, 'readonly', s => request(s.getAll() as IDBRequest<T[]>))
  return all.sort((a, b) => b.startedAt - a.startedAt)
}

export const listGames = () => listNewestFirst<GameRecord>('games')
export const listPuzzleAttempts = () => listNewestFirst<PuzzleAttempt>('puzzleAttempts')

export const deleteGame = (id: string) => withStore('games', 'readwrite', s => request(s.delete(id)))

// Merge records in. When an id already exists, the most recently updated copy wins.
export async function importHistory(data: HistoryData): Promise<void> {
  for (const store of ['games', 'puzzleAttempts'] as const) {
    await withStore(store, 'readwrite', async s => {
      await Promise.all(data[store].map(async record => {
        const existing = await request(s.get(record.id) as IDBRequest<{ updatedAt: number } | undefined>)
        if (!existing || existing.updatedAt < record.updatedAt) await request(s.put(record))
      }))
    })
  }
}

export async function clearHistory(): Promise<void> {
  await withStore('games', 'readwrite', s => request(s.clear()))
  await withStore('puzzleAttempts', 'readwrite', s => request(s.clear()))
}
