import { describe, expect, it } from 'vitest'
import { isSeasonStartBeforeChristmasEve } from './dateRules'

describe('season start cutoff', () => {
  it.each([
    ['2026-12-23', 2026, true],
    ['2026-12-24', 2026, false],
    ['2026-12-25', 2026, false],
    ['2026-11-30', 2026, true],
    ['2027-01-01', 2026, false],
    ['2026-12-25', 2027, true],
  ] as const)('validates %s against season year %s', (date, year, expected) => {
    expect(isSeasonStartBeforeChristmasEve(date, year)).toBe(expected)
  })
})
