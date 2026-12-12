import { describe, it, expect, beforeEach } from 'vitest'
import { loadSettings, saveSettings } from '../services/settings.ts'

describe('difficulty migration from 5 to 10 levels', () => {
  beforeEach(() => localStorage.clear())

  it.each([[1, 1], [2, 2], [3, 5], [4, 7], [5, 10]])('old level %i becomes %i', (old, next) => {
    localStorage.setItem('freechess-settings', JSON.stringify({ difficulty: old }))
    expect(loadSettings().difficulty).toBe(next)
  })

  it('leaves settings saved with the new levels alone', () => {
    saveSettings({ ...loadSettings(), difficulty: 4 })
    expect(loadSettings().difficulty).toBe(4)
  })
})

describe('settings saved by older versions', () => {
  beforeEach(() => localStorage.clear())

  it.each([['small', 13], ['medium', 16], ['large', 19], ['xlarge', 22]])('label size %s becomes %d px text', (labelSize, px) => {
    localStorage.setItem('freechess-settings', JSON.stringify({ version: 2, labelSize, contentSize: 'small' }))
    expect(loadSettings().textSize).toBe(px)
  })

  it('keeps every other choice and ignores retired keys', () => {
    localStorage.setItem('freechess-settings', JSON.stringify({
      version: 2, theme: 'light', boardTheme: 'midnight', surface: 'bold', autoSpeak: false, audio: false, difficulty: 7,
    }))
    expect(loadSettings()).toMatchObject({ theme: 'light', boardTheme: 'midnight', audio: false, difficulty: 7, textSize: 16, showCoordinates: true })
  })

  it('does not apply the old label size again after a new text size is saved', () => {
    localStorage.setItem('freechess-settings', JSON.stringify({ version: 2, labelSize: 'xlarge' }))
    saveSettings({ ...loadSettings(), textSize: 13 })
    expect(loadSettings().textSize).toBe(13)
  })
})
