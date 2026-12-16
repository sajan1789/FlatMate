import { describe, expect, it } from 'vitest'
import { cycleFor, cycleProgress, cycleStart, cyclesBetween, earliestOpenDate, isLockedDate, nextCycle, openingDate, previousCycle } from './cycle'

describe('monthly cycles (8th → 7th)', () => {
  it('puts each date in the right cycle (same cases as the database test)', () => {
    const cases = [['2026-01-07', '2025-12-08'], ['2026-01-08', '2026-01-08'], ['2026-02-07', '2026-01-08'], ['2026-02-08', '2026-02-08'],
      ['2026-03-31', '2026-03-08'], ['2026-12-31', '2026-12-08'], ['2026-01-01', '2025-12-08'], ['2024-03-07', '2024-02-08']]
    for (const [day, start] of cases) expect(`${day} -> ${cycleStart(day)}`).toBe(`${day} -> ${start}`)
  })
  it('knows the end, length and label', () => {
    expect(cycleFor('2026-01-20')).toMatchObject({ start: '2026-01-08', end: '2026-02-07', days: 31, label: '8 Jan – 7 Feb 2026' })
    expect(cycleFor('2026-02-10')).toMatchObject({ start: '2026-02-08', end: '2026-03-07', days: 28 })
    expect(cycleFor('2024-02-10').days).toBe(29) // leap year
    expect(cycleFor('2026-12-25')).toMatchObject({ start: '2026-12-08', end: '2027-01-07', label: '8 Dec – 7 Jan 2027' })
  })
  it('steps backwards and forwards without gaps or overlaps', () => {
    let c = cycleFor('2026-01-15')
    for (let i = 0; i < 30; i++) {
      const n = nextCycle(c)
      expect(n.start > c.end).toBe(true)
      expect(previousCycle(n)).toEqual(c)
      c = n
    }
    expect(openingDate(cycleFor('2026-03-20'))).toBe('2026-03-07')
  })
  it('tracks progress through the cycle', () => {
    const c = cycleFor('2026-12-16')
    expect(cycleProgress(c, '2026-12-08')).toEqual({ day: 1, daysLeft: 30 })
    expect(cycleProgress(c, '2026-12-16')).toEqual({ day: 9, daysLeft: 22 })
    expect(cycleProgress(c, '2027-01-07')).toEqual({ day: 31, daysLeft: 0 })
  })
  it('lists cycles newest first', () => {
    expect(cyclesBetween('2026-01-20', '2026-03-10').map((c) => c.start)).toEqual(['2026-03-08', '2026-02-08', '2026-01-08'])
  })
})

describe('closed-cycle lock with a grace period until the 10th (mirrors the database)', () => {
  it('keeps the previous cycle open on the 8th, 9th and 10th only', () => {
    expect(earliestOpenDate('2026-03-08')).toBe('2026-02-08')
    expect(earliestOpenDate('2026-03-10')).toBe('2026-02-08')
    expect(earliestOpenDate('2026-03-11')).toBe('2026-03-08')
    expect(earliestOpenDate('2026-03-15')).toBe('2026-03-08')
    expect(earliestOpenDate('2026-04-07')).toBe('2026-03-08')
    expect(earliestOpenDate('2027-01-09')).toBe('2026-12-08') // across the new year
  })
  it('says which dates are locked', () => {
    expect(isLockedDate('2026-03-07', '2026-03-15')).toBe(true)
    expect(isLockedDate('2026-03-08', '2026-03-15')).toBe(false)
    expect(isLockedDate('2026-02-20', '2026-03-10')).toBe(false)
    expect(isLockedDate('2026-02-07', '2026-03-10')).toBe(true)
  })
})
