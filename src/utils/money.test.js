import { describe, expect, it } from 'vitest'
import { MAX_PAISE, MoneyError, formatINR, paiseToRupeesString, rupeesToPaise, sumPaise, tryRupeesToPaise } from './money'

describe('rupeesToPaise', () => {
  it.each([
    ['1200', 120000],
    ['1,200.50', 120050],
    ['₹ 99', 9900],
    ['0.1', 10],
    ['0.01', 1],
    ['12.3', 1230],
    [12.5, 1250],
    ['.5x', null],
  ])('parses %s', (input, expected) => {
    expect(tryRupeesToPaise(input)).toBe(expected)
  })

  it('avoids floating point error (19.99 * 100 = 1998.9999...)', () => {
    expect(rupeesToPaise('19.99')).toBe(1999)
    expect(rupeesToPaise('0.29')).toBe(29)
    expect(rupeesToPaise('1.15')).toBe(115)
  })

  it.each(['', '  ', 'abc', '1.234', '-5', '1e5', '1.', '.', null, undefined])('rejects %j', (input) => {
    expect(() => rupeesToPaise(input)).toThrow(MoneyError)
  })

  it('rejects amounts above the maximum', () => {
    expect(rupeesToPaise(String(MAX_PAISE / 100))).toBe(MAX_PAISE)
    expect(() => rupeesToPaise(String(MAX_PAISE / 100 + 1))).toThrow(/too large/)
  })
})

describe('formatting', () => {
  it('uses Indian digit grouping', () => {
    expect(formatINR(12005000)).toBe('₹1,20,050.00')
    expect(formatINR(99)).toBe('₹0.99')
    expect(formatINR(0)).toBe('₹0.00')
  })

  it('handles negatives and optional decimals', () => {
    expect(formatINR(-60050)).toBe('-₹600.50')
    expect(formatINR(120000, { decimals: false })).toBe('₹1,200')
    expect(formatINR(120050, { decimals: false })).toBe('₹1,200.50')
  })

  it('round-trips through an editable string', () => {
    expect(paiseToRupeesString(120050)).toBe('1200.50')
    expect(paiseToRupeesString(5)).toBe('0.05')
    expect(rupeesToPaise(paiseToRupeesString(123456))).toBe(123456)
  })

  it('refuses non-integer paise', () => {
    expect(() => formatINR(10.5)).toThrow(MoneyError)
    expect(() => sumPaise([1, 0.5])).toThrow(MoneyError)
  })
})

describe('sumPaise', () => {
  it('adds exactly', () => {
    expect(sumPaise([1999, 1, 0])).toBe(2000)
    expect(sumPaise([])).toBe(0)
  })
})
