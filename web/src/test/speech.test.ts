import { beforeEach, afterEach, expect, it, vi } from 'vitest'

interface FakeRecognition {
  onresult: ((e: unknown) => void) | null
  onerror: ((e: unknown) => void) | null
  onend: (() => void) | null
}
let recognitions: FakeRecognition[]

beforeEach(() => {
  recognitions = []
  vi.resetModules()
  vi.stubGlobal('SpeechRecognition', class {
    onresult = null
    onerror = null
    onend = null
    constructor() { recognitions.push(this) }
    start() {}
    stop() {}
    abort() {}
  })
})
afterEach(() => vi.unstubAllGlobals())

const result = (text: string, isFinal: boolean) => Object.assign([{ transcript: text }], { isFinal })

async function listen() {
  const { speech } = await import('../services/speech.ts')
  const handlers = { onResult: vi.fn(), onInterim: vi.fn(), onEnd: vi.fn(), onError: vi.fn() }
  speech.startListening(handlers)
  return { speech, ...handlers }
}

it('reports each phrase once, on its own', async () => {
  const { onResult, onInterim } = await listen()
  const [first, interim, second] = [result('undo', true), result('knight', false), result(' knight f3', true)]
  recognitions[0].onresult!({ resultIndex: 0, results: [first] })
  recognitions[0].onresult!({ resultIndex: 1, results: [first, interim] })
  recognitions[0].onresult!({ resultIndex: 1, results: [first, second] })
  expect(onResult.mock.calls).toEqual([['undo'], ['knight f3']])
  expect(onInterim.mock.calls).toEqual([['knight']])
})

it('goes quiet once stopped', async () => {
  const { speech, onEnd } = await listen()
  speech.stopListening()
  recognitions[0].onend?.()
  expect(onEnd).not.toHaveBeenCalled()
})

it('reports errors that retrying will not fix, but not a pause in speech', async () => {
  const { onError } = await listen()
  recognitions[0].onerror!({ error: 'no-speech' })
  expect(onError).not.toHaveBeenCalled()
  recognitions[0].onerror!({ error: 'not-allowed' })
  expect(onError).toHaveBeenCalledWith('not-allowed')
})

it('reports a browser without speech recognition', async () => {
  vi.stubGlobal('SpeechRecognition', undefined)
  const { onError } = await listen()
  expect(onError).toHaveBeenCalledWith('unsupported')
})
