import { describe, expect, it } from 'vitest'
import { csvCell, expensesToCsv, paiseToPlain, toCsv } from './csv'
import { RECEIPT_MAX_BYTES, receiptPathFor, sniffImageType, validateReceipt } from './receipt'
import { addDays, presetRange, validateRange } from './reportRange'

describe('csv', () => {
  it('quotes commas, quotes and newlines', () => {
    expect(csvCell('a,b')).toBe('"a,b"')
    expect(csvCell('say "hi"')).toBe('"say ""hi"""')
    expect(csvCell('l1\nl2')).toBe('"l1\nl2"')
    expect(csvCell(null)).toBe('')
    expect(csvCell(12)).toBe('12')
  })
  it('neutralises spreadsheet formulas', () => {
    for (const bad of ['=SUM(A1)', '+1', '-1+2', '@cmd', '\tx']) expect(csvCell(bad).replace(/^"/, '')).toMatch(/^'/)
  })
  it('formats paise as plain decimals', () => {
    expect(paiseToPlain(123450)).toBe('1234.50')
    expect(paiseToPlain(5)).toBe('0.05')
    expect(paiseToPlain(0)).toBe('0.00')
  })
  it('builds an expense export', () => {
    const names = { a: 'Asha', b: 'Bala' }
    const csv = expensesToCsv([{ expenseDate: '2026-03-01', title: '=evil', category: 'food', amountPaise: 100050, paidBy: 'a', createdBy: 'a', splitType: 'equal', notes: 'x, y', shares: [{ userId: 'a', sharePaise: 50025 }, { userId: 'b', sharePaise: 50025 }] }], (id) => names[id])
    const [head, row] = csv.split('\r\n')
    expect(head).toBe('Date,Title,Category,Amount (INR),Paid by,Added by,Split,Shared by,Notes')
    expect(row).toBe(`2026-03-01,'=evil,food,1000.50,Asha,Asha,equal,Asha 500.25; Bala 500.25,"x, y"`)
  })
  it('toCsv joins with CRLF', () => expect(toCsv(['a'], [['1']])).toBe('a\r\n1'))
})

describe('receipt validation', () => {
  const file = (bytes, type, size) => ({ type, size: size ?? bytes.length, slice: () => ({ arrayBuffer: async () => new Uint8Array(bytes).buffer }) })
  const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]
  const JPG = [0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]
  const WEBP = [0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]
  it('sniffs real image headers', () => {
    expect(sniffImageType(PNG)).toBe('image/png')
    expect(sniffImageType(JPG)).toBe('image/jpeg')
    expect(sniffImageType(WEBP)).toBe('image/webp')
    expect(sniffImageType([0x4d, 0x5a, 0, 0])).toBeNull()
  })
  it('accepts genuine images and nothing', async () => {
    expect(await validateReceipt(file(PNG, 'image/png'))).toBeNull()
    expect(await validateReceipt(file(JPG, 'image/jpeg'))).toBeNull()
    expect(await validateReceipt(null)).toBeNull()
  })
  it('rejects wrong type, too large, empty and disguised files', async () => {
    expect(await validateReceipt(file(PNG, 'application/pdf'))).toMatch(/JPEG, PNG or WebP/)
    expect(await validateReceipt(file(PNG, 'image/png', RECEIPT_MAX_BYTES + 1))).toMatch(/5 MB/)
    expect(await validateReceipt(file([], 'image/png', 0))).toMatch(/empty/)
    expect(await validateReceipt(file([0x4d, 0x5a, 0x90, 0, 0, 0, 0, 0, 0, 0, 0, 0], 'image/png'))).toMatch(/real image/)
    expect(await validateReceipt(file(JPG, 'image/png'))).toMatch(/real image/)
  })
  it('builds a path whose first segment is the flat id', () => {
    expect(receiptPathFor('flat-1', 'image/webp', 'abc')).toBe('flat-1/abc.webp')
  })
})

describe('report ranges', () => {
  it('computes presets', () => {
    expect(presetRange('this-month', '2026-02-14')).toEqual({ from: '2026-02-01', to: '2026-02-28' })
    expect(presetRange('this-month', '2028-02-14')).toEqual({ from: '2028-02-01', to: '2028-02-29' })
    expect(presetRange('last-month', '2026-01-10')).toEqual({ from: '2025-12-01', to: '2025-12-31' })
    expect(presetRange('last-30', '2026-03-01')).toEqual({ from: '2026-01-31', to: '2026-03-01' })
    expect(presetRange('last-3-months', '2026-02-14')).toEqual({ from: '2025-12-01', to: '2026-02-28' })
    expect(presetRange('last-3-months', '2026-06-14')).toEqual({ from: '2026-04-01', to: '2026-06-30' })
    expect(presetRange('this-year', '2026-06-14')).toEqual({ from: '2026-01-01', to: '2026-12-31' })
  })
  it('adds days across month ends', () => expect(addDays('2026-12-31', 1)).toBe('2027-01-01'))
  it('validates custom ranges', () => {
    expect(validateRange({ from: '2026-01-01', to: '2026-01-31' })).toBeNull()
    expect(validateRange({ from: '2026-02-01', to: '2026-01-31' })).toMatch(/on or before/)
    expect(validateRange({ from: '', to: '2026-01-31' })).toMatch(/valid/)
    expect(validateRange({ from: '2000-01-01', to: '2026-01-31' })).toMatch(/10 years/)
  })
})

import { escapeLike, searchPattern } from './search'
describe('search pattern', () => {
  it('escapes LIKE wildcards', () => expect(escapeLike('50%_off\\')).toBe('50\\%\\_off\\\\'))
  it('builds a contains pattern, or null when empty', () => {
    expect(searchPattern('  milk  ')).toBe('%milk%')
    expect(searchPattern('   ')).toBeNull()
    expect(searchPattern('a,b)(c')).toBe('%a b c%')
    expect(searchPattern('x'.repeat(300))).toBe(`%${'x'.repeat(100)}%`)
  })
})
