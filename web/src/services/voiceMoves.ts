import type { Chess, PieceSymbol } from 'chess.js'

const PIECES: Record<string, PieceSymbol> = {
  king: 'k', queen: 'q', rook: 'r', bishop: 'b', knight: 'n', pawn: 'p', horse: 'n', tower: 'r',
}
const PIECE_WORD = new RegExp(`\\b(${Object.keys(PIECES).join('|')})\\b`)

const NUMBERS: Record<string, string> = {
  one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8',
}

// Speech recognition hears words: "e4" sometimes comes out as "eat for" or "he four".
const FILE_SOUNDS: Record<string, string> = {
  hey: 'a', ay: 'a', eh: 'a', bee: 'b', be: 'b', see: 'c', sea: 'c',
  dee: 'd', he: 'e', eat: 'e', ee: 'e', ef: 'f', eff: 'f',
  gee: 'g', ji: 'g', aitch: 'h', age: 'h',
}
const RANK_SOUNDS: Record<string, string> = { too: '2', to: '2', for: '4' }

function findSquare(spoken: string): string | null {
  const plain = spoken.match(/\b([a-h])\s*([1-8])\b/)
  if (plain) return plain[1] + plain[2]

  const words = spoken.split(/\s+/)
  for (let i = 0; i < words.length - 1; i++) {
    const square = (FILE_SOUNDS[words[i]] ?? words[i]) + (RANK_SOUNDS[words[i + 1]] ?? words[i + 1])
    if (/^[a-h][1-8]$/.test(square)) return square
  }
  return null
}

// Parse spoken text into a legal move in SAN, or a command: __undo__, __resign__ or __new_game__.
export function parseVoiceMove(text: string, chess: Chess): string | null {
  const spoken = text.toLowerCase().trim().replace(/\b[a-z]+\b/g, word => NUMBERS[word] ?? word)
  const moves = chess.moves({ verbose: true })

  // Exact notation like "e4", "Nf3", "Bb5"
  const exact = moves.find(m => m.san.toLowerCase() === spoken.replace(/\s+/g, ''))
  if (exact) return exact.san

  const castling = spoken.match(/\bcastl(?:e|es|ing)\b(?:\s*(king|short|queen|long))?|\b(short|long)\s+castle/)
  if (castling) {
    const side = castling[1] ?? castling[2] ?? 'king'
    const queenside = side === 'queen' || side === 'long'
    return moves.find(m => queenside ? m.isQueensideCastle() : m.isKingsideCastle())?.san ?? null
  }

  if (/\b(undo|take\s*back|go\s*back)\b/.test(spoken)) return '__undo__'
  if (/\b(resign|give\s*up)\b/.test(spoken)) return '__resign__'
  if (/\b(new\s*game|restart|start\s*over|reset)\b/.test(spoken)) return '__new_game__'

  // "knight to f3", "pawn takes d5", "takes on d5", "e4"
  const square = findSquare(spoken)
  const piece = PIECES[spoken.match(PIECE_WORD)?.[1] ?? '']
  const capture = /\b(takes?|captures?)\b/.test(spoken)
  const matches = moves.filter(m =>
    m.to === square
    && (!piece || m.piece === piece)
    && (!capture || m.captured)
    && (!m.promotion || m.promotion === 'q'))

  // With only a square to go by, a pawn move is the likeliest meaning, then any other quiet move.
  const move = matches.find(m => m.piece === 'p' && !m.captured) ?? matches.find(m => !m.captured) ?? matches[0]
  return move?.san ?? null
}
