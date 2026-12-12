import { describe, it, expect } from 'vitest'
import { Chess } from 'chess.js'
import { buildPgn, gameRecordPgn } from '../services/pgn.ts'

describe('buildPgn', () => {
  it('emits seven-tag roster + movetext', () => {
    const c = new Chess()
    c.move('e4')
    c.move('e5')
    c.move('Nf3')
    const pgn = buildPgn(c, { event: 'Test game', white: 'Alice', black: 'Bob', result: '*' })

    expect(pgn).toContain('[Event "Test game"]')
    expect(pgn).toContain('[White "Alice"]')
    expect(pgn).toContain('[Black "Bob"]')
    expect(pgn).toContain('[Site "chess.freegamestore.online"]')
    expect(pgn).toContain('[Result "*"]')
    expect(pgn).toMatch(/\[Date "\d{4}\.\d{2}\.\d{2}"\]/)
    // Movetext
    expect(pgn).toContain('1. e4 e5 2. Nf3')
  })

  it('escapes double quotes in header values', () => {
    const c = new Chess()
    const pgn = buildPgn(c, { white: 'Said "the king"' })
    expect(pgn).toContain(`[White "Said 'the king'"]`)
  })

  it('uses sensible defaults when headers omitted', () => {
    const c = new Chess()
    const pgn = buildPgn(c)
    expect(pgn).toContain('[Event "Casual game"]')
    expect(pgn).toContain('[White "White"]')
    expect(pgn).toContain('[Black "Black"]')
    expect(pgn).toContain('[Result "*"]')
  })

  it('writes one header block and the result of a resigned game, dated when it was played', () => {
    const pgn = gameRecordPgn({
      id: 'g', startedAt: new Date(2026, 0, 5, 1).getTime(), updatedAt: 0, endedAt: 0, playerColor: 'b', difficulty: 5,
      status: 'resigned', result: 'loss', moves: ['e4', 'e5'], analyses: {}, opening: null, undos: 0, hints: 0, playedMs: 0,
    })
    expect(pgn.match(/\[Event /g)).toHaveLength(1)
    expect(pgn).toContain('[Date "2026.01.05"]')
    expect(pgn).toContain('[Black "You"]')
    expect(pgn).toContain('[Result "1-0"]')
    expect(pgn).toMatch(/\n\n1\. e4 e5 1-0\n$/)
    const replay = new Chess()
    replay.loadPgn(pgn)
    expect(replay.history()).toEqual(['e4', 'e5'])
  })
})
