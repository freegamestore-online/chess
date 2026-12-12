// A batch of UCI commands whose output ends with a "bestmove" line
interface Search {
  commands: string[]
  lines: string[]
  resolve: (lines: string[]) => void
}

export const MATE = 99999

const MAX_SKILL = 20
const LOAD_TIMEOUT_MS = 10_000
// Most searches reach their depth well before this; Firefox can be ten times slower than Chrome.
const MAX_SEARCH_MS = 3000

class StockfishService {
  private worker: Worker | null = null
  private loading: Promise<boolean> | null = null
  private running: Search | null = null
  private queue: Search[] = []

  get ready() { return this.worker !== null }

  // Loads the engine on the first call. Resolves to whether it can be used.
  init(): Promise<boolean> {
    this.loading ??= new Promise((resolve) => {
      let worker: Worker
      try {
        worker = new Worker('/stockfish/stockfish.js')
      } catch {
        resolve(false)
        return
      }

      // Also covers a crash after loading: searches end without a move, so nobody waits forever.
      const fail = () => {
        clearTimeout(timeout)
        worker.terminate()
        this.worker = null
        this.loading = Promise.resolve(false)
        for (const search of [this.running, ...this.queue]) search?.resolve([])
        this.running = null
        this.queue = []
        resolve(false)
      }
      const timeout = setTimeout(fail, LOAD_TIMEOUT_MS)

      worker.onerror = fail
      worker.onmessage = ({ data: line }: MessageEvent<string>) => {
        if (!this.worker && line.includes('uciok')) {
          clearTimeout(timeout)
          this.worker = worker
          resolve(true)
        } else if (this.running) {
          this.running.lines.push(line)
          if (line.startsWith('bestmove')) {
            this.running.resolve(this.running.lines)
            this.running = null
            this.runNext()
          }
        }
      }
      worker.postMessage('uci')
    })
    return this.loading
  }

  private runNext() {
    if (this.running) return
    this.running = this.queue.shift() ?? null
    this.running?.commands.forEach(cmd => this.worker!.postMessage(cmd))
  }

  // Skill level is global engine state, so every search sets its own: the opponent
  // plays at the chosen level while coaching and hints always use full strength.
  private search(fen: string, depth: number, skill: number, setup: string[] = []): Promise<string[]> {
    if (!this.worker) return Promise.resolve([])
    return new Promise((resolve) => {
      this.queue.push({
        commands: [`setoption name Skill Level value ${skill}`, ...setup, `position fen ${fen}`, `go depth ${depth} movetime ${MAX_SEARCH_MS}`],
        lines: [],
        resolve,
      })
      this.runNext()
    })
  }

  async findBestMove(fen: string, depth: number, skill: number): Promise<string | null> {
    return bestMove(await this.search(fen, depth, skill, ['ucinewgame']))
  }

  // Score in centipawns from the side to move; a forced mate is close to ±99999.
  async evaluate(fen: string, depth: number): Promise<{ score: number; bestMove: string | null }> {
    const lines = await this.search(fen, depth, MAX_SKILL)
    const [, unit, value] = lines.findLast(l => / score (cp|mate) /.test(l))?.match(/ score (cp|mate) (-?\d+)/) ?? []
    let score = Number(value ?? 0)
    if (unit === 'mate') score = score > 0 ? MATE - score : -MATE - score
    return { score, bestMove: bestMove(lines) }
  }
}

function bestMove(lines: string[]): string | null {
  return lines.at(-1)?.match(/^bestmove\s+(\S+)/)?.[1] ?? null
}

export const stockfish = new StockfishService()
