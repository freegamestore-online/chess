import { beforeEach, expect, it, vi } from 'vitest'

const synthesis = { getVoices: () => [{ lang: 'en-US' }], speak: vi.fn(), cancel: vi.fn() }

beforeEach(() => {
  vi.resetModules()
  vi.clearAllMocks()
  vi.stubGlobal('speechSynthesis', synthesis)
  vi.stubGlobal('SpeechSynthesisUtterance', class {})
})

it('speaks only while narration is on, and stops at once when it is turned off', async () => {
  const { speech } = await import('../services/speech.ts')
  speech.speak('e4')
  expect(synthesis.speak).toHaveBeenCalledTimes(1)

  synthesis.cancel.mockClear()
  speech.setNarration(false)
  expect(synthesis.cancel).toHaveBeenCalled()
  await speech.speak('e5')
  expect(synthesis.speak).toHaveBeenCalledTimes(1)

  speech.setNarration(true)
  speech.speak('e6')
  expect(synthesis.speak).toHaveBeenCalledTimes(2)
})
