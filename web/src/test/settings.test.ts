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
