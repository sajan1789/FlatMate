import { useMemo, useRef, useState } from 'react'
import { IndianRupee } from 'lucide-react'
import Alert from '../common/Alert'
import Button from '../common/Button'
import CopyButton from '../common/CopyButton'
import Input from '../common/Input'
import Modal from '../common/Modal'
import Select from '../common/Select'
import { formatINR, rupeesToPaise } from '../../utils/money'
import { METHODS, NOTES_MAX, emptySettleForm, toSettleArgs, validateSettleForm } from '../../utils/settlement'

/**
 * Record a payment between two people. Direction is fixed by the debt
 * (debtor pays creditor); the amount can be lowered for a partial payment.
 * Mounted fresh per open (see `key` in the caller) so each opening has its own idempotency key.
 */
export default function SettleModal({ pair, nameOf, payee, onClose, onSubmit, submitting, serverError }) {
  const [form, setForm] = useState(() => emptySettleForm(pair.amountPaise))
  const [submitted, setSubmitted] = useState(false)
  const key = useRef(crypto.randomUUID())
  const errors = useMemo(() => (submitted ? validateSettleForm(form, { outstandingPaise: pair.amountPaise }) : {}), [submitted, form, pair.amountPaise])
  const set = (field) => (event) => setForm((f) => ({ ...f, [field]: event.target.value }))

  let remaining = null
  try { remaining = pair.amountPaise - rupeesToPaise(form.amount) } catch { /* shown as a field error */ }

  const submit = (event) => {
    event.preventDefault()
    setSubmitted(true)
    if (Object.keys(validateSettleForm(form, { outstandingPaise: pair.amountPaise })).length > 0) return
    onSubmit({ args: toSettleArgs(form, { paidBy: pair.from, paidTo: pair.to }), idempotencyKey: key.current })
  }

  const iPay = pair.iOwe
  const showUpi = iPay && form.method === 'upi' && payee?.upiId

  return (
    <Modal open onClose={onClose}
      title={iPay ? `Pay ${nameOf(pair.to)}` : `Record payment from ${nameOf(pair.from)}`}
      description={`${iPay ? 'You owe' : `${nameOf(pair.from)} owes you`} ${formatINR(pair.amountPaise)}. Enter what was actually paid.`}>
      <form onSubmit={submit} noValidate className="space-y-4">
        {serverError && <Alert variant="error">{serverError}</Alert>}
        <Input label="Amount paid (₹)" icon={IndianRupee} inputMode="decimal" value={form.amount} onChange={set('amount')} error={errors.amount}
          hint={remaining !== null && remaining >= 0 && !errors.amount ? (remaining === 0 ? 'This settles the balance in full.' : `${formatINR(remaining)} will still be outstanding.`) : undefined} />
        <div className="grid grid-cols-2 gap-3">
          <Select label="Method" value={form.method} onChange={set('method')} error={errors.method} options={METHODS} />
          <Input label="Date" type="date" value={form.date} onChange={set('date')} error={errors.date} />
        </div>
        {showUpi && (
          <div className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 p-3 text-sm">
            <span className="min-w-0 truncate text-slate-600">{nameOf(pair.to)}’s UPI ID: <span className="font-medium text-slate-900">{payee.upiId}</span></span>
            <CopyButton text={payee.upiId} />
          </div>
        )}
        <div>
          <label htmlFor="settle-notes" className="mb-1.5 block text-sm font-medium text-slate-700">Note (optional)</label>
          <textarea id="settle-notes" rows={2} maxLength={NOTES_MAX} value={form.notes} onChange={set('notes')}
            className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 shadow-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100" />
        </div>
        <p className="text-xs text-slate-500">Payments can’t be edited or deleted. A mistaken one can be reversed from the history, which keeps both entries on record.</p>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose} disabled={submitting}>Cancel</Button>
          <Button type="submit" loading={submitting}>{iPay ? 'Record payment' : 'Confirm received'}</Button>
        </div>
      </form>
    </Modal>
  )
}
