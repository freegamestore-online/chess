import type { Difficulty, PlayerColor } from '../types.ts'

const STORAGE_KEY = 'freechess-settings'

export type ThemePreference = 'system' | 'light' | 'dark'
export type FontSizePreference = 'small' | 'medium' | 'large' | 'xlarge'
export type MotionPreference = 'full' | 'reduced'
export type SurfacePreference = 'soft' | 'bold'
export type BoardTheme = 'classic' | 'green' | 'icy' | 'dark' | 'midnight'

export interface Settings {
  theme: ThemePreference
  labelSize: FontSizePreference
  contentSize: FontSizePreference
  motion: MotionPreference
  surface: SurfacePreference
  boardTheme: BoardTheme
  audio: boolean
  microphone: boolean
  difficulty: Difficulty
  playerColor: PlayerColor
  boardFlipped: boolean
  showCoaching: boolean
  showEvalBar: boolean
  autoSpeak: boolean
}

const defaults: Settings = {
  theme: 'dark',
  labelSize: 'medium',
  contentSize: 'medium',
  motion: 'full',
  surface: 'soft',
  boardTheme: 'classic',
  audio: true,
  microphone: false,
  difficulty: 2,
  playerColor: 'w',
  boardFlipped: false,
  showCoaching: true,
  showEvalBar: true,
  autoSpeak: true,
}

// Settings saved before version 2 used 5 difficulty levels; keep the same strength.
const VERSION = 2
const FIVE_TO_TEN_LEVELS: Record<number, Difficulty> = { 3: 5, 4: 7, 5: 10 }

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const { version, ...saved } = JSON.parse(raw)
      if (!version && saved.difficulty in FIVE_TO_TEN_LEVELS) {
        saved.difficulty = FIVE_TO_TEN_LEVELS[saved.difficulty]
      }
      return { ...defaults, ...saved }
    }
  } catch { /* ignore */ }
  return defaults
}

export function saveSettings(settings: Settings) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...settings, version: VERSION }))
}
