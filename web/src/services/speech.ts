const LANG = 'en-US'

interface ListenHandlers {
  onResult: (text: string) => void
  onInterim: (text: string) => void
  // Recognition ended by itself, as browsers do after a silence
  onEnd: () => void
  // Listening is not possible, so starting again won't help
  onError: (error: string) => void
}

class SpeechService {
  private listeners: (() => void)[] = []
  private recognition: SpeechRecognition | null = null
  // Undefined in browsers/webviews without Web Speech synthesis; speaking is then a no-op.
  private synthesis: SpeechSynthesis | undefined = window.speechSynthesis
  private voicesLoaded = false
  // Mirrors the "Audio narration" setting; useApplySettings keeps it in sync.
  private narration = true

  isListening = false

  constructor() {
    if (!this.synthesis) return
    if (this.synthesis.getVoices().length > 0) {
      this.voicesLoaded = true
    } else {
      this.synthesis.addEventListener('voiceschanged', () => {
        this.voicesLoaded = true
      }, { once: true })
    }
  }

  subscribe(fn: () => void) {
    this.listeners.push(fn)
    return () => { this.listeners = this.listeners.filter(l => l !== fn) }
  }

  private setListening(isListening: boolean) {
    this.isListening = isListening
    this.listeners.forEach(fn => fn())
  }

  startListening({ onResult, onInterim, onEnd, onError }: ListenHandlers) {
    this.stopListening()

    const SR = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!SR) {
      onError('unsupported')
      return
    }

    const recognition = new SR()
    this.recognition = recognition
    recognition.lang = LANG
    recognition.interimResults = true
    recognition.continuous = true

    recognition.onstart = () => this.setListening(true)

    recognition.onresult = (e) => {
      // `results` keeps every phrase since listening started; only those from resultIndex on are new.
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const text = e.results[i][0].transcript.trim()
        if (e.results[i].isFinal) onResult(text)
        else onInterim(text)
      }
    }

    recognition.onerror = (e) => {
      if (e.error !== 'no-speech' && e.error !== 'aborted') onError(e.error)
    }

    recognition.onend = () => {
      this.setListening(false)
      onEnd()
    }

    recognition.start()
  }

  stopListening() {
    const { recognition } = this
    if (!recognition) return
    this.recognition = null
    recognition.onstart = recognition.onresult = recognition.onerror = recognition.onend = null
    recognition.abort()
    this.setListening(false)
  }

  speak(text: string) {
    const { synthesis } = this
    if (!synthesis || !this.narration) return

    const speakNow = () => {
      synthesis.cancel()
      const utterance = new SpeechSynthesisUtterance(text)
      utterance.lang = LANG
      utterance.rate = 0.9
      const voice = synthesis.getVoices().find(v => v.lang.startsWith(LANG))
      if (voice) utterance.voice = voice
      synthesis.speak(utterance)
    }

    if (this.voicesLoaded) speakNow()
    else synthesis.addEventListener('voiceschanged', speakNow, { once: true })
  }

  setNarration(on: boolean) {
    this.narration = on
    if (!on) this.synthesis?.cancel()
  }
}

export const speech = new SpeechService()
