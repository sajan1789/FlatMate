/**
 * Balance calculations. Pure functions, integer paise only.
 *
 * Model: PAIRWISE netting. For every pair of people we net everything they
 * owe each other (expenses in both directions plus settlements) into at most
 * one debt. That means:
 *   - no duplicate or opposing debts between the same two people,
 *   - a settlement can be validated exactly against what is outstanding,
 *   - each person's net balance = money owed to them - money they owe,
 *     and the nets of all members always sum to zero.
 *
 * The database function `flat_pair_balances` is the authority; this module
 * mirrors it for instant UI feedback and is parity-tested against it.
 *
 * Shapes:
 *   expense:    { paidBy, amountPaise, deletedAt?, shares: [{ userId, sharePaise }] }
 *   settlement: { paidBy, paidTo, amountPaise }
 *   pair:       { from (debtor), to (creditor), amountPaise }   amountPaise > 0
 */
import { assertPaise } from './money'

export class SettlementError extends Error {
  constructor(message) {
    super(message)
    this.name = 'SettlementError'
  }
}

/** Net debts between every pair of people. Deleted expenses are ignored. */
export function computePairBalances({ expenses = [], settlements = [] }) {
  // key "a|b" with a < b; value > 0 means a owes b
  const nets = new Map()
  const add = (debtor, creditor, amount) => {
    if (debtor === creditor || amount === 0) return
    assertPaise(amount)
    const [a, b] = debtor < creditor ? [debtor, creditor] : [creditor, debtor]
    const key = `${a}|${b}`
    nets.set(key, (nets.get(key) ?? 0) + (debtor === a ? amount : -amount))
  }

  for (const expense of expenses) {
    if (expense.deletedAt) continue
    for (const share of expense.shares) add(share.userId, expense.paidBy, share.sharePaise)
  }
  // A settlement "X paid Y" reduces what X owes Y, i.e. acts like Y owing X.
  for (const s of settlements) add(s.paidTo, s.paidBy, s.amountPaise)

  const pairs = []
  for (const [key, net] of nets) {
    if (net === 0) continue
    const [a, b] = key.split('|')
    pairs.push(net > 0 ? { from: a, to: b, amountPaise: net } : { from: b, to: a, amountPaise: -net })
  }
  return pairs.sort((x, y) => y.amountPaise - x.amountPaise || (x.from + x.to).localeCompare(y.from + y.to))
}

/**
 * Net position per person. Positive = should receive, negative = owes.
 * Every id in `memberIds` is present (0 if nothing owed). Sum is always 0.
 */
export function computeMemberBalances({ memberIds = [], expenses = [], settlements = [] }) {
  const balances = new Map(memberIds.map((id) => [id, 0]))
  for (const { from, to, amountPaise } of computePairBalances({ expenses, settlements })) {
    balances.set(from, (balances.get(from) ?? 0) - amountPaise)
    balances.set(to, (balances.get(to) ?? 0) + amountPaise)
  }
  return balances
}

/** How much `debtor` currently owes `creditor` (0 if nothing / reversed). */
export function outstandingBetween(pairs, debtor, creditor) {
  return pairs.find((p) => p.from === debtor && p.to === creditor)?.amountPaise ?? 0
}

/** Throws SettlementError unless `paidBy` really owes `paidTo` at least `amountPaise`. */
export function validateSettlement({ pairs, paidBy, paidTo, amountPaise }) {
  if (!paidBy || !paidTo) throw new SettlementError('Choose who paid and who received')
  if (paidBy === paidTo) throw new SettlementError('You cannot settle with yourself')
  if (!Number.isSafeInteger(amountPaise) || amountPaise <= 0) throw new SettlementError('Amount must be greater than zero')
  const owed = outstandingBetween(pairs, paidBy, paidTo)
  if (owed === 0) throw new SettlementError('Nothing is owed in this direction')
  if (amountPaise > owed) throw new SettlementError('Amount is more than the outstanding balance')
  return owed
}
