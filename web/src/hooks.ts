import { useState, useEffect, useEffectEvent, useLayoutEffect, useSyncExternalStore, useCallback } from 'react'
import { flushSync } from 'react-dom'
import { speech } from './services/speech.ts'
import { boardColors, boardVars, pieceColors, pieceVars, resolveTheme } from './services/appearance.ts'
import { loadSettings, saveSettings, type Settings } from './services/settings.ts'

interface VoiceHandlers {
  onResult: (text: string) => void
  onInterim: (text: string) => void
  onError: (error: string) => void
}

// Listens for as long as `active`, always calling the latest handlers. Returns whether the
// microphone is actually open.
export function useVoiceInput(active: boolean, handlers: VoiceHandlers): boolean {
  const onResult = useEffectEvent(handlers.onResult)
  const onInterim = useEffectEvent(handlers.onInterim)
  const onError = useEffectEvent(handlers.onError)

  useEffect(() => {
    if (!active) return
    let restart: ReturnType<typeof setTimeout> | undefined
    const listen = () => speech.startListening({
      // Rendered at once: two phrases can arrive together, and the second must see the first's move.
      onResult: text => flushSync(() => onResult(text)),
      onInterim: text => onInterim(text),
      onError: error => onError(error),
      onEnd: () => { restart = setTimeout(listen, 200) },
    })
    listen()
    return () => {
      clearTimeout(restart)
      speech.stopListening()
    }
  }, [active])

  return useSyncExternalStore(cb => speech.subscribe(cb), () => speech.isListening)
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
