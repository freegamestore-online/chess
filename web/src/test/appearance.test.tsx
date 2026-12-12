import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react'
import { BOARD_PRESETS, PIECES, PIECE_PRESETS, boardColors, boardPreset, contrast, pieceVars, type BoardColors, type PieceColors } from '../services/appearance.ts'
import { defaultPreferences, loadSettings, type Settings } from '../services/settings.ts'
import { useApplySettings, useSettings } from '../hooks.ts'
import { PreferencesTab } from '../components/PreferencesTab.tsx'

beforeEach(() => {
  localStorage.clear()
  window.matchMedia = vi.fn().mockReturnValue({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })
})
afterEach(cleanup)

const rootVar = (name: string) => document.documentElement.style.getPropertyValue(name)

function expectReadable(pieces: PieceColors, board: BoardColors) {
  const vars = pieceVars(pieces, board)
  expect(contrast(vars['--piece-w'], vars['--piece-b'])).toBeGreaterThanOrEqual(2)
  for (const side of ['--piece-w', '--piece-b']) {
    for (const square of [board.light, board.dark]) {
      const best = Math.max(contrast(vars[side], square), contrast(vars[`${side}-outline`], square))
      expect(best).toBeGreaterThanOrEqual(3)
    }
  }
}

describe('piece colours', () => {
  it('are readable for every piece and board preset', () => {
    for (const theme of ['light', 'dark'] as const) {
      for (const board of BOARD_PRESETS) {
        for (const pieces of PIECE_PRESETS) expectReadable(PIECES[pieces], boardPreset(board, theme))
      }
    }
  })

  it('stay readable for any custom combination', () => {
    const steps = ['#000000', '#333333', '#7a7a7a', '#808080', '#c04040', '#40a0ff', '#ffff00', '#ffffff']
    for (const white of steps) for (const black of steps) for (const light of steps) for (const dark of steps) {
      const board = boardColors({ ...loadSettings(), boardTheme: 'custom', customBoard: { light, dark } }, 'light')
      expect(contrast(board.light, board.dark)).toBeGreaterThanOrEqual(1.25)
      expectReadable({ white, black }, board)
    }
  })

  it('keep the traditional look on the default board', () => {
    expect(pieceVars(PIECES.classic, boardPreset('classic', 'dark'))).toEqual({
      '--piece-w': '#ffffff', '--piece-w-outline': '#000000',
      '--piece-b': '#000000', '--piece-b-outline': '#000000', '--piece-b-detail': '#ffffff',
    })
  })
})

describe('useApplySettings', () => {
  it('puts every appearance setting on the root element', () => {
    const settings: Settings = {
      ...loadSettings(), theme: 'light', textSize: 22, boardTheme: 'green', pieceTheme: 'red',
      motion: 'reduced', showCoordinates: false, showLegalMoves: false, showLastMove: false,
    }
    renderHook(() => useApplySettings(settings))
    const root = document.documentElement
    expect(root.style.fontSize).toBe('22px')
    expect(rootVar('--text-scale')).toBe('1.375')
    expect(rootVar('--board-dark')).toBe('#769656')
    expect(rootVar('--piece-b')).toBe('#b3261e')
    expect(root.dataset).toMatchObject({ theme: 'light', motion: 'reduced', coordinates: 'false', legalMoves: 'false', lastMove: 'false' })
  })
})

describe('PreferencesTab', () => {
  function Screen() {
    const { settings, updateSettings } = useSettings()
    return <PreferencesTab settings={settings} updateSettings={updateSettings} />
  }

  it('shows the colour inputs for a custom board and saves them', () => {
    render(<Screen />)
    expect(screen.queryByLabelText('Dark squares')).toBeNull()
    fireEvent.click(screen.getAllByRole('button', { name: 'Custom' })[0])
    fireEvent.input(screen.getByLabelText('Dark squares'), { target: { value: '#123456' } })
    expect(loadSettings()).toMatchObject({ boardTheme: 'custom', customBoard: { dark: '#123456' } })
  })

  it('resets the preferences but not the game settings', () => {
    localStorage.setItem('freechess-settings', JSON.stringify({ version: 2, difficulty: 9, playerColor: 'b', boardFlipped: true, theme: 'light', textSize: 22, audio: false }))
    render(<Screen />)
    fireEvent.click(screen.getByRole('button', { name: 'Reset to defaults' }))
    expect(loadSettings()).toEqual({ ...defaultPreferences, difficulty: 9, playerColor: 'b', boardFlipped: true, microphone: false })
  })
})
