import { describe, it, expect, beforeEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { Chess } from 'chess.js'
import {
  PUZZLE_BANDS, filterPuzzles, loadPuzzleFilter, pickPuzzle, savePuzzleFilter, themeName, trainingThemes,
} from '../services/puzzles.ts'
import type { Puzzle } from '../types.ts'

const PUZZLES_PATH = resolve(__dirname, '../../public/puzzles.json')
const puzzles: Puzzle[] = JSON.parse(readFileSync(PUZZLES_PATH, 'utf-8'))

describe('puzzles.json bundle', () => {
  it('has 10,000 distinct puzzles', () => {
    expect(puzzles.length).toBe(10_000)
    expect(new Set(puzzles.map(p => p.id)).size).toBe(10_000)
  })

  it('every puzzle has required fields', () => {
    const invalid = puzzles.filter(p => !(
      /^[A-Za-z0-9]+$/.test(p.id) &&
      /^[rnbqkpRNBQKP1-8/]+ [wb] /.test(p.fen) &&
      // Opponent's setup move, then the player's moves with replies in between
      p.moves.split(' ').length % 2 === 0 &&
      p.rating > 0 &&
      p.themes.length > 0
    ))
    expect(invalid).toEqual([])
  })

  it('every solution move is legal from its predecessor', () => {
    for (const p of puzzles) {
      const chess = new Chess(p.fen)
      for (const uci of p.moves.split(' ')) {
        try {
          chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
        } catch {
          throw new Error(`Puzzle ${p.id}: move ${uci} from FEN ${chess.fen()} is not legal`)
        }
      }
    }
  }, 120_000) // replays 10,000 puzzles; slow on a busy machine

  it('stocks every difficulty band evenly', () => {
    for (const { id } of PUZZLE_BANDS) {
      expect(filterPuzzles(puzzles, { band: id, theme: 'all' }).length, id).toBe(2500)
    }
  })

  it('offers the common themes, without tags that are not training themes', () => {
    const names = trainingThemes(puzzles).map(themeName)
    for (const name of ['Fork', 'Pin', 'Skewer', 'Mate in 1', 'Mate in 2', 'Endgame', 'X-ray attack']) {
      expect(names).toContain(name)
    }
    expect(names).not.toContain('Short')
    expect(names).not.toContain('Crushing')
  })
})

describe('puzzle filters', () => {
  const puzzle = (id: string, rating: number, ...themes: string[]): Puzzle =>
    ({ id, rating, themes, fen: '', moves: '' })
  const sample = [
    puzzle('a', 1199, 'fork'),
    puzzle('b', 1200, 'fork', 'endgame'),
    puzzle('c', 1599, 'pin'),
    puzzle('d', 2000, 'pin'),
  ]
  const ids = (list: Puzzle[]) => list.map(p => p.id).join('')

  beforeEach(() => localStorage.clear())

  it('combines band and theme', () => {
    expect(ids(filterPuzzles(sample, { band: 'all', theme: 'all' }))).toBe('abcd')
    expect(ids(filterPuzzles(sample, { band: 'medium', theme: 'all' }))).toBe('bc')
    expect(ids(filterPuzzles(sample, { band: 'all', theme: 'fork' }))).toBe('ab')
    expect(ids(filterPuzzles(sample, { band: 'medium', theme: 'fork' }))).toBe('b')
    expect(ids(filterPuzzles(sample, { band: 'expert', theme: 'fork' }))).toBe('')
  })

  it('picks an unsolved puzzle other than the current one, repeating only when it must', () => {
    expect(pickPuzzle(sample, { a: true, b: true }, 'c')?.id).toBe('d')
    expect(pickPuzzle(sample.slice(0, 2), { a: true, b: true }, 'a')?.id).toBe('b')
    expect(pickPuzzle(sample.slice(0, 1), { a: true }, 'a')?.id).toBe('a')
    expect(pickPuzzle([], {})).toBeUndefined()
  })

  it('remembers the filter', () => {
    expect(loadPuzzleFilter()).toEqual({ band: 'all', theme: 'all' })
    savePuzzleFilter({ band: 'hard', theme: 'pin' })
    expect(loadPuzzleFilter()).toEqual({ band: 'hard', theme: 'pin' })
  })
})
