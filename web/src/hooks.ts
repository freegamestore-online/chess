import { useState, useLayoutEffect, useSyncExternalStore, useCallback } from 'react'
import { speech, type SpeechState } from './services/speech.ts'
import { boardColors, boardVars, pieceColors, pieceVars, resolveTheme } from './services/appearance.ts'
import { loadSettings, saveSettings, type Settings } from './services/settings.ts'

export function useSpeech(): SpeechState {
  return useSyncExternalStore(
    (cb) => speech.subscribe(cb),
    () => speech.state,
  )
}

export function useSettings() {
  const [settings, setSettings] = useState<Settings>(loadSettings)

  const updateSettings = useCallback((patch: Partial<Settings>) => {
    setSettings(prev => {
      const next = { ...prev, ...patch }
      saveSettings(next)
      return next
    })
  }, [])

  return { settings, updateSettings }
}

// Layout effect, so the first frame already has the player's colours and text size.
export function useApplySettings(settings: Settings) {
  useLayoutEffect(() => {
    const root = document.documentElement
    const media = window.matchMedia('(prefers-color-scheme: dark)')

    const applyTheme = () => {
      const theme = resolveTheme(settings.theme)
      root.dataset.theme = theme
      const meta = document.getElementById('theme-color') as HTMLMetaElement | null
      if (meta) meta.content = theme === 'dark' ? '#000000' : '#ffffff'

      const board = boardColors(settings, theme)
      const vars = { ...boardVars(board), ...pieceVars(pieceColors(settings), board) }
      Object.entries(vars).forEach(([name, value]) => root.style.setProperty(name, value))
    }

    applyTheme()
    root.dataset.motion = settings.motion
    root.dataset.coordinates = String(settings.showCoordinates)
    root.dataset.legalMoves = String(settings.showLegalMoves)
    root.dataset.lastMove = String(settings.showLastMove)

    root.style.fontSize = `${settings.textSize}px`
    root.style.setProperty('--text-scale', String(settings.textSize / 16))

    speech.setNarration(settings.audio)

    media.addEventListener('change', applyTheme)
    return () => media.removeEventListener('change', applyTheme)
  }, [settings])
}
