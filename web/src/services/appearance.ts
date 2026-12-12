import type { Settings, ThemePreference } from './settings.ts'

export interface BoardColors { light: string; dark: string; highlight?: string }
export interface PieceColors { white: string; black: string }

const BOARDS = {
  classic: { light: '#f0d9b5', dark: '#b58863' },
  green: { light: '#eeeed2', dark: '#769656' },
  blue: { light: '#e6ecf5', dark: '#6688b5' },
  icy: { light: '#dee3e6', dark: '#8ca2ad', highlight: 'rgba(100, 180, 255, 0.4)' },
  purple: { light: '#ece4f5', dark: '#9273b3' },
  coral: { light: '#f7e1d7', dark: '#cc7f6b' },
  grey: { light: '#e2e2e2', dark: '#969696' },
  dark: { light: '#4b4847', dark: '#312e2b', highlight: 'rgba(255, 200, 50, 0.35)' },
  midnight: { light: '#3d4557', dark: '#262c3a', highlight: 'rgba(130, 170, 255, 0.3)' },
} satisfies Record<string, BoardColors>
// The classic board is dimmed in the dark app theme.
const CLASSIC_DIMMED: BoardColors = { light: '#c8aa82', dark: '#8b6b4a' }

export const PIECES = {
  classic: { white: '#ffffff', black: '#000000' },
  wood: { white: '#f6dfb8', black: '#5b3219' },
  soft: { white: '#f3efe6', black: '#454545' },
  red: { white: '#ffffff', black: '#b3261e' },
  blue: { white: '#ffffff', black: '#1f4e9e' },
} satisfies Record<string, PieceColors>

export type BoardPreset = keyof typeof BOARDS
export type PiecePreset = keyof typeof PIECES
export const BOARD_PRESETS = Object.keys(BOARDS) as BoardPreset[]
export const PIECE_PRESETS = Object.keys(PIECES) as PiecePreset[]

export function resolveTheme(theme: ThemePreference): 'light' | 'dark' {
  if (theme !== 'system') return theme
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

export function boardPreset(preset: BoardPreset, theme: 'light' | 'dark'): BoardColors {
  return preset === 'classic' && theme === 'dark' ? CLASSIC_DIMMED : BOARDS[preset]
}

export function boardColors({ boardTheme, customBoard }: Settings, theme: 'light' | 'dark'): BoardColors {
  if (boardTheme !== 'custom') return boardPreset(boardTheme, theme)
  let { light, dark } = customBoard
  // Two near-identical colours would leave a board without squares.
  while (contrast(light, dark) < 1.25) [light, dark] = spread(light, dark)
  return { light, dark }
}

export function pieceColors({ pieceTheme, customPieces }: Settings): PieceColors {
  return pieceTheme === 'custom' ? customPieces : PIECES[pieceTheme]
}

export function boardVars({ light, dark, highlight }: BoardColors): Record<string, string> {
  const hint = minContrast('#000000', [light, dark]) > minContrast('#ffffff', [light, dark]) ? '0, 0, 0' : '255, 255, 255'
  return {
    '--board-light': light,
    '--board-dark': dark,
    '--board-highlight': highlight ?? 'rgba(255, 255, 0, 0.4)',
    '--board-move-hint': `rgba(${hint}, 0.2)`,
  }
}

// Fills and outlines for both sides. Colours that would make the sides look alike, or a piece
// vanish on a square, are moved apart (one towards white, the other towards black) until
// either the fill or the outline has 3:1 contrast on every square.
export function pieceVars({ white, black }: PieceColors, { light, dark }: BoardColors): Record<string, string> {
  const squares = [light, dark]
  const whiteIsLighter = luminance(white) >= luminance(black)
  let [lighter, darker] = whiteIsLighter ? [white, black] : [black, white]
  while (contrast(lighter, darker) < 2) [lighter, darker] = spread(lighter, darker)
  while (visibility(lighter, outlineFor(lighter, squares), squares) < 3) lighter = mix(lighter, 255)
  while (visibility(darker, outlineFor(darker, squares), squares) < 3) darker = mix(darker, 0)
  const [w, b] = whiteIsLighter ? [lighter, darker] : [darker, lighter]

  const detail = outlineFor(b, squares)
  return {
    '--piece-w': w,
    '--piece-w-outline': outlineFor(w, squares),
    '--piece-b': b,
    // Traditionally the black pieces have no separate outline; add one only where they need it.
    '--piece-b-outline': minContrast(b, squares) >= 3 ? b : detail,
    '--piece-b-detail': detail,
  }
}

function outlineFor(fill: string, squares: string[]): string {
  const score = (outline: string) => Math.min(contrast(outline, fill), visibility(fill, outline, squares))
  return score('#000000') >= score('#ffffff') ? '#000000' : '#ffffff'
}

function visibility(fill: string, outline: string, squares: string[]): number {
  return Math.min(...squares.map((sq) => Math.max(contrast(fill, sq), contrast(outline, sq))))
}

function minContrast(color: string, others: string[]): number {
  return Math.min(...others.map((other) => contrast(color, other)))
}

function spread(a: string, b: string): [string, string] {
  return luminance(a) >= luminance(b) ? [mix(a, 255), mix(b, 0)] : [mix(a, 0), mix(b, 255)]
}

function channels(hex: string): number[] {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
}

// One step of 10% towards white (255) or black (0).
function mix(hex: string, target: 0 | 255): string {
  return '#' + channels(hex).map((c) => Math.round(c + (target - c) * 0.1).toString(16).padStart(2, '0')).join('')
}

function luminance(hex: string): number {
  const [r, g, b] = channels(hex).map((c) => {
    const s = c / 255
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

// WCAG contrast ratio, 1 to 21.
export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)]
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}
