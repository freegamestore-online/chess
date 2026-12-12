import type { Difficulty, PlayerColor } from '../types.ts'
import type { BoardPreset, PieceColors, PiecePreset } from './appearance.ts'

export const SETTINGS_KEY = 'freechess-settings'

// Root font size in px; everything in the app is sized in rem. 16 is the browser default.
export const TEXT_SIZES = [13, 14.5, 16, 17.5, 19, 22] as const

export type ThemePreference = 'system' | 'light' | 'dark'
export type TextSize = (typeof TEXT_SIZES)[number]
export type MotionPreference = 'full' | 'reduced'
export type BoardTheme = BoardPreset | 'custom'
export type PieceTheme = PiecePreset | 'custom'

// What the settings screen controls, and "Reset to defaults" resets.
export interface Preferences {
  theme: ThemePreference
  textSize: TextSize
  motion: MotionPreference
  boardTheme: BoardTheme
  customBoard: { light: string; dark: string }
  pieceTheme: PieceTheme
  customPieces: PieceColors
  showCoordinates: boolean
  showLegalMoves: boolean
  showLastMove: boolean
  audio: boolean
  showCoaching: boolean
  showEvalBar: boolean
}

export interface Settings extends Preferences {
  microphone: boolean
  difficulty: Difficulty
  playerColor: PlayerColor
  boardFlipped: boolean
}

export const defaultPreferences: Preferences = {
  theme: 'dark',
  textSize: 16,
  motion: 'full',
  boardTheme: 'classic',
  customBoard: { light: '#f2e3c6', dark: '#4f8a8b' },
  pieceTheme: 'classic',
  customPieces: { white: '#ffe9b0', black: '#4a1f5c' },
  showCoordinates: true,
  showLegalMoves: true,
  showLastMove: true,
  audio: true,
  showCoaching: true,
  showEvalBar: true,
}

const defaults: Settings = {
  ...defaultPreferences,
  microphone: false,
  difficulty: 2,
  playerColor: 'w',
  boardFlipped: false,
}

// Settings saved before version 2 used 5 difficulty levels; keep the same strength.
const VERSION = 2
const FIVE_TO_TEN_LEVELS: Record<number, Difficulty> = { 3: 5, 4: 7, 5: 10 }

// textSize replaced labelSize; keep the size the player had chosen.
const LABEL_TO_TEXT_SIZE: Record<string, TextSize> = { small: 13, medium: 16, large: 19, xlarge: 22 }

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY)
    if (raw) {
      const { version, labelSize, ...saved } = JSON.parse(raw)
      if (!version && saved.difficulty in FIVE_TO_TEN_LEVELS) {
        saved.difficulty = FIVE_TO_TEN_LEVELS[saved.difficulty]
      }
      if (labelSize in LABEL_TO_TEXT_SIZE) {
        saved.textSize = LABEL_TO_TEXT_SIZE[labelSize]
      }
      return { ...defaults, ...saved }
    }
  } catch { /* ignore */ }
  return defaults
}

export function saveSettings(settings: Settings) {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...settings, version: VERSION })) } catch { /* ignore */ }
}
