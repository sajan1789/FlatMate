/** CSV export helpers. Pure. Cells that a spreadsheet would run as a formula are neutralised. */

const FORMULA_START = /^[=+\-@\t\r]/

export function csvCell(value) {
  let text = value === null || value === undefined ? '' : String(value)
  // CSV/formula injection: a cell starting with = + - @ would execute in Excel/Sheets.
  if (FORMULA_START.test(text)) text = `'${text}`
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

export const toCsv = (header, rows) => [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n')

/** Paise -> "1234.50" (plain number for spreadsheets, no symbol or grouping). */
export const paiseToPlain = (paise) => `${Math.trunc(paise / 100)}.${String(paise % 100).padStart(2, '0')}`

export function expensesToCsv(expenses, nameOf) {
  const header = ['Date', 'Title', 'Category', 'Amount (INR)', 'Paid by', 'Added by', 'Split', 'Shared by', 'Notes']
  const rows = expenses.map((e) => [
    e.expenseDate, e.title, e.category, paiseToPlain(e.amountPaise), nameOf(e.paidBy), nameOf(e.createdBy), e.splitType,
    e.shares.map((s) => `${nameOf(s.userId)} ${paiseToPlain(s.sharePaise)}`).join('; '), e.notes ?? '',
  ])
  return toCsv(header, rows)
}
