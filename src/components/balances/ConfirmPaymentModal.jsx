import { useRef, useState } from 'react'
import { CalendarDays, IndianRupee } from 'lucide-react'
import Alert from '../common/Alert'
import Button from '../common/Button'
import Input from '../common/Input'
import Modal from '../common/Modal'
import { useAuth } from '../../hooks/useAuth'
import { useRecordSettlement } from '../../hooks/useSettlements'
import { friendlyApiError } from '../../utils/apiErrors'
import { cn } from '../../utils/cn'
import { earliestOpenDate } from '../../utils/cycle'
import { todayISO } from '../../utils/expenseForm'
import { formatDay } from '../../utils/format'
import { formatINR, tryRupeesToPaise } from '../../utils/money'
import { METHODS, emptySettleForm, toSettleArgs, validateSettleForm } from '../../utils/settlement'

/**
 * "Did Rahul pay you?" — the receiver confirms money that already reached them (UPI, cash or bank, outside the app).
 * There are no in-app payments. The amount starts as the full outstanding balance and can be lowered for a part payment.
 * The database re-checks everything: only the receiver can confirm, never more than is owed, never in a closed cycle or the future.
 * Mounted fresh for each opening, so each confirmation has its own idempotency key (a double tap records it once).
 */
export default function ConfirmPaymentModal({ flatId, payer, payerName, outstandingPaise, onClose, onDone }) {
  const { user } = useAuth()
  const today = todayISO()
  const earliest = earliestOpenDate(today)
  const record = useRecordSettlement()
  const key = useRef(crypto.randomUUID())
  const [form, setForm] = useState(() => emptySettleForm(outstandingPaise, today))
  const [submitted, setSubmitted] = useState(false)

  const check = (f) => {
    const errors = validateSettleForm(f, { outstandingPaise, today })
    if (!errors.date && f.date < earliest) errors.date = `Choose ${formatDay(earliest)} or later (earlier monthly cycles are closed)`
    return errors
  }
  const errors = submitted ? check(form) : {}
  const amount = tryRupeesToPaise(form.amount)
  const set = (field) => (event) => setForm((f) => ({ ...f, [field]: event.target.value }))

  const submit = (event) => {
    event.preventDefault()
    setSubmitted(true)
    if (Object.keys(check(form)).length) return
    const args = toSettleArgs(form, { paidBy: payer, paidTo: user.id })
    record.mutate({ flatId, args, idempotencyKey: key.current }, {
      onSuccess: () => onDone(`${formatINR(args.p_amount_paise)} from ${payerName} confirmed. Your balance with ${payerName} is updated.`),
    })
  }

  return (
    <Modal open onClose={onClose} title={`Did ${payerName} pay you?`}
      description={`Confirm only money that has reached you. ${payerName} owes you ${formatINR(outstandingPaise)}.`}>
      <form onSubmit={submit} noValidate className="space-y-4" data-testid="confirm-payment">
        {record.isError && <Alert variant="error">{friendlyApiError(record.error)}</Alert>}
        <Input label="Amount received (₹)" icon={IndianRupee} inputMode="decimal" autoComplete="off" value={form.amount} onChange={set('amount')}
          error={errors.amount} hint="Change it if they paid only part of it." />
        <Input label="Date received" type="date" icon={CalendarDays} value={form.date} onChange={set('date')} error={errors.date}
          min={earliest} max={today} />
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium text-slate-700">Paid by</legend>
          <div className="grid grid-cols-3 gap-2">
            {METHODS.map((m) => (
              <label key={m.value} className="relative cursor-pointer">
                <input type="radio" name="method" value={m.value} checked={form.method === m.value} onChange={set('method')} className="peer sr-only" />
                <span className={cn(
                  'flex h-11 items-center justify-center rounded-xl border text-sm font-medium transition-colors sm:h-10',
                  'peer-focus-visible:ring-2 peer-focus-visible:ring-brand-500',
                  form.method === m.value ? 'border-brand-600 bg-brand-50 text-brand-800' : 'border-slate-200 bg-white text-slate-700 active:bg-slate-100',
                )}>{m.label}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose} disabled={record.isPending}>Cancel</Button>
          <Button type="submit" loading={record.isPending}>
            {amount && amount > 0 ? `Confirm ${formatINR(amount)} received` : 'Confirm received'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
