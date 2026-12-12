import { DIFFICULTY_LABELS } from '../types.ts'
import { clearHistory, importHistory, listGames, listPuzzleAttempts, type HistoryData } from './history.ts'
import { loadSavedGame, SAVE_KEY } from './playPersistence.ts'
import { loadSettings, saveSettings } from './settings.ts'

const SETTINGS_KEY = 'freechess-settings'
const SOLVED_KEY = 'freechess-puzzles-solved'

const FORMAT = 'freechess-history'
const VERSION = 1

export interface Backup {
  format: typeof FORMAT
  version: typeof VERSION
  exportedAt: string
  history: HistoryData
  storage: Record<string, string>  // the app's localStorage entries, as stored
}

// The game's own keys. Anything else on this origin (theme, session) belongs to the platform SDK.
const isAppKey = (key: string) => key.startsWith('freechess-') || key.startsWith('chess.')

export function loadSolvedPuzzles(): Record<string, boolean> {
  return JSON.parse(localStorage.getItem(SOLVED_KEY) ?? '{}')
}

export async function createBackup(): Promise<Backup> {
  const storage: Record<string, string> = {}
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i)!
    if (isAppKey(key)) storage[key] = localStorage.getItem(key)!
  }
  return {
    format: FORMAT,
    version: VERSION,
    exportedAt: new Date().toISOString(),
    history: { games: await listGames(), puzzleAttempts: await listPuzzleAttempts() },
    storage,
  }
}

type Check = (v: unknown) => boolean

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const isString: Check = v => typeof v === 'string'
const isNumber: Check = v => typeof v === 'number'
const orNull = (check: Check): Check => v => v === null || check(v)
const oneOf = (...values: unknown[]): Check => v => values.includes(v)
const listOf = (check: Check): Check => v => Array.isArray(v) && v.every(check)
const shape = (fields: Record<string, Check>): Check => v =>
  isObject(v) && Object.entries(fields).every(([key, check]) => check(v[key]))

const isColor = oneOf('w', 'b')
const isDifficulty = oneOf(...Object.keys(DIFFICULTY_LABELS).map(Number))
const isStatus = oneOf('playing', 'checkmate', 'stalemate', 'draw', 'resigned')

const isAnalysis = shape({
  move: isString,
  evaluation: isNumber,
  bestMove: orNull(isString),
  bestEval: isNumber,
  category: oneOf('brilliant', 'great', 'good', 'inaccuracy', 'mistake', 'blunder'),
  explanation: isString,
})
const isAnalyses: Check = v => isObject(v) && Object.values(v).every(isAnalysis)

const isGame = shape({
  id: isString,
  startedAt: isNumber,
  updatedAt: isNumber,
  endedAt: orNull(isNumber),
  playerColor: isColor,
  difficulty: isDifficulty,
  status: isStatus,
  result: oneOf('win', 'loss', 'draw', 'unfinished'),
  moves: listOf(isString),
  analyses: isAnalyses,
  opening: orNull(isString),
  undos: isNumber,
  hints: isNumber,
  playedMs: isNumber,
})

const isAttempt = shape({
  id: isString,
  puzzleId: isString,
  rating: isNumber,
  themes: listOf(isString),
  startedAt: isNumber,
  updatedAt: isNumber,
  endedAt: orNull(isNumber),
  outcome: oneOf('solved', 'skipped', 'in-progress'),
  wrongMoves: listOf(isString),
  hints: isNumber,
})

const optional = (check: Check): Check => v => v === undefined || check(v)

const STORAGE_CHECKS: Record<string, Check> = {
  [SETTINGS_KEY]: shape({ difficulty: optional(isDifficulty), playerColor: optional(isColor) }),
  [SOLVED_KEY]: isObject,
  [SAVE_KEY]: shape({
    pgn: isString,
    analyses: isAnalyses,
    gameStatus: isStatus,
    playerColor: isColor,
    savedAt: isNumber,
    game: optional(shape({ id: isString, startedAt: orNull(isNumber), undos: isNumber, hints: isNumber })),
    record: optional(orNull(isGame)),
  }),
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

// Throws an Error whose message can be shown to the player.
export function parseBackup(text: string): Backup {
  const data = parseJson(text)
  if (!isObject(data) || data.format !== FORMAT) {
    throw new Error('This file is not a chess history export.')
  }
  if (data.version !== VERSION) {
    throw new Error('This file was made by a different version of the game and cannot be read.')
  }
  const damaged = (what: string) => new Error(`This file is damaged (${what}).`)
  const { history, storage } = data
  if (!isObject(history) || !listOf(isGame)(history.games)) throw damaged('games')
  if (!listOf(isAttempt)(history.puzzleAttempts)) throw damaged('puzzles')
  if (!isObject(storage) || !Object.keys(storage).every(isAppKey) || !Object.values(storage).every(isString)) {
    throw damaged('settings')
  }
  for (const [key, check] of Object.entries(STORAGE_CHECKS)) {
    if (key in storage && !check(parseJson(storage[key] as string))) throw damaged(key)
  }
  return data as unknown as Backup
}

// The app reads its settings at startup, so reload the page afterwards.
export async function restoreBackup({ history, storage }: Backup): Promise<void> {
  await importHistory(history)
  for (const [key, value] of Object.entries(storage)) {
    if (key === SOLVED_KEY) {
      localStorage.setItem(key, JSON.stringify({ ...loadSolvedPuzzles(), ...JSON.parse(value) }))
    } else if (key !== SAVE_KEY || localStorage.getItem(SAVE_KEY) === null) {
      localStorage.setItem(key, value)
    }
  }
  // The board only resumes a game played with the colour in the settings.
  const current = loadSavedGame()
  if (current) saveSettings({ ...loadSettings(), playerColor: current.playerColor })
}

export async function clearAll(): Promise<void> {
  await clearHistory()
  localStorage.removeItem(SOLVED_KEY)
}
