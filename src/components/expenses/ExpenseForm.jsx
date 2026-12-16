import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Type } from 'lucide-react'
import Alert from '../common/Alert'
import Button from '../common/Button'
import Card, { CardBody, CardHeader } from '../common/Card'
import Input from '../common/Input'
import { CATEGORIES } from '../../utils/categories'
import { cn } from '../../utils/cn'
import { changeSplitType, previewShares, toExpenseArgs, todayISO, validateExpenseForm } from '../../utils/expenseForm'
import { earliestOpenDate } from '../../utils/cycle'
import { formatINR, tryRupeesToPaise } from '../../utils/money'
import ParticipantSelector from './ParticipantSelector'
import ReceiptField from './ReceiptField'
import SplitTypeTabs from './SplitTypeTabs'

/**
 * Focus the amount automatically only with a mouse/trackpad. On touch screens iOS would focus the field without
 * opening the keyboard, which also hides the Save bar (see .keyboard-hide), so the person would see neither.
 */
const FINE_POINTER = typeof window !== 'undefined' && window.matchMedia?.('(pointer: fine)').matches

/** Phones: smaller field labels so the whole form fits one screen. Same as before from the sm breakpoint up. */
const COMPACT_LABEL = 'max-sm:mb-1 max-sm:text-xs max-sm:text-slate-600'

/** Category picker: one-tap chips (native radio buttons, so arrow keys and screen readers work as usual). */
function CategoryChips({ value, onChange, error }) {
  // On phones the chips scroll sideways: keep the chosen one visible (e.g. "Groceries" is fifth in the list).
  const row = useRef(null)
  useEffect(() => {
    const scroller = row.current
    const chip = scroller?.querySelector('input:checked')?.parentElement
    if (!scroller || !chip || scroller.scrollWidth <= scroller.clientWidth) return
    const left = chip.offsetLeft // the row is `relative`, so this is measured from the row itself
    if (left < scroller.scrollLeft || left + chip.offsetWidth > scroller.scrollLeft + scroller.clientWidth) {
      scroller.scrollLeft = Math.max(0, left - (scroller.clientWidth - chip.offsetWidth) / 2)
    }
  }, [value])
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1.5 text-sm font-medium text-slate-700 max-sm:sr-only">Category</legend>
      <div ref={row} className="no-scrollbar relative -mx-3 flex gap-2 overflow-x-auto px-3 pb-0.5 sm:-mx-0 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
        {CATEGORIES.map(({ value: v, label, icon: Icon }) => (
          <label key={v} className="relative shrink-0 cursor-pointer">
            <input type="radio" name="category" value={v} checked={value === v} onChange={() => onChange(v)} className="peer sr-only" />
            <span className={cn(
              'flex h-10 items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium transition-colors',
              'peer-focus-visible:ring-2 peer-focus-visible:ring-brand-500 peer-focus-visible:ring-offset-1',
              value === v ? 'border-brand-600 bg-brand-600 text-white shadow-sm' : 'border-slate-200 bg-white text-slate-700 active:bg-slate-100',
            )}>
              <Icon className="size-4" aria-hidden />{label}
            </span>
          </label>
        ))}
      </div>
      {error && <p role="alert" className="mt-1 text-sm text-red-600">{error}</p>}
    </fieldset>
  )
}

/**
 * Shared by Add and Edit. All rules live in utils/expenseForm.js; the database
 * re-checks everything on save and recomputes the shares itself.
 *
 * "Paid by" and "Notes" are no longer shown, but both stay in the form state and are sent on save:
 *  - a new expense is paid by the person adding it (emptyForm sets paidBy = you);
 *  - editing keeps the original payer and notes untouched (update_expense overwrites notes, so they must be sent back).
 */
export default function ExpenseForm({ members, meId, initialForm, mode, submitting, serverError, onSubmit, cancelTo, existingReceiptPath = null }) {
  const [form, setForm] = useState(initialForm)
  const [submitted, setSubmitted] = useState(false)
  const [receipt, setReceipt] = useState({ file: null, remove: false })
  const memberIds = useMemo(() => members.map((m) => m.userId), [members])

  const preview = useMemo(() => previewShares(form), [form])
  // After the first submit attempt, errors update live as the user fixes them.
  // Dates in closed monthly cycles can't be used (the database refuses them too).
  const earliestDate = earliestOpenDate(todayISO())
  const errors = useMemo(() => (submitted ? validateExpenseForm(form, { memberIds, earliestDate }) : {}), [submitted, form, memberIds, earliestDate])
  const totalPaise = tryRupeesToPaise(form.amount) ?? 0
  const payer = form.paidBy === meId ? 'you' : members.find((m) => m.userId === form.paidBy)?.name ?? 'a former member'
  // Problems with fields that are not on screen (should not happen, but must never be silent).
  const hiddenProblem = errors.paidBy ? `${errors.paidBy}: the payer is no longer in this flat.` : errors.notes ?? null

  const set = (field) => (event) => setForm((f) => ({ ...f, [field]: event.target.value }))

  const submit = (event) => {
    event.preventDefault()
    setSubmitted(true)
    if (Object.keys(validateExpenseForm(form, { memberIds, earliestDate })).length > 0) return
    onSubmit(toExpenseArgs(form), receipt)
  }

  const saveLabel = mode === 'edit' ? 'Save changes' : 'Save expense'

  return (
    <form onSubmit={submit} noValidate className="grid grid-cols-1 gap-2.5 sm:gap-6">
      {serverError && <Alert variant="error">{serverError}</Alert>}
      {hiddenProblem && <Alert variant="error">{hiddenProblem}</Alert>}

      <Card>
        <CardHeader className="hidden sm:flex" title="Details" />
        <CardBody className="grid gap-2.5 max-sm:p-3 sm:grid-cols-2 sm:gap-4 [&>*]:min-w-0">
          {/* Amount first and large: it is what people think of first. */}
          <div className="sm:col-span-2">
            <div className={cn(
              'rounded-xl border bg-white px-3.5 pb-1 pt-2 shadow-sm transition-colors focus-within:ring-2',
              errors.amount ? 'border-red-400 focus-within:ring-red-200' : 'border-slate-300 focus-within:border-brand-500 focus-within:ring-brand-100',
            )}>
              <div className="flex items-center justify-between gap-2 text-xs">
                <label htmlFor="expense-amount" className="font-medium text-slate-600">Amount <span className="font-normal text-slate-500">· paid by {payer}</span></label>
                {totalPaise > 0 && !errors.amount && <span className="font-medium tabular-nums text-slate-600" data-testid="amount-formatted">{formatINR(totalPaise)}</span>}
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-2xl font-semibold text-slate-400" aria-hidden>₹</span>
                <input
                  id="expense-amount" inputMode="decimal" autoComplete="off" enterKeyHint="done" placeholder="0.00"
                  value={form.amount} onChange={set('amount')} autoFocus={mode === 'create' && FINE_POINTER}
                  aria-invalid={Boolean(errors.amount)} aria-describedby={errors.amount ? 'expense-amount-error' : undefined}
                  className="h-10 w-full min-w-0 bg-transparent text-3xl font-semibold tabular-nums text-slate-900 outline-none placeholder:text-slate-300"
                />
              </div>
            </div>
            {errors.amount && <p id="expense-amount-error" role="alert" className="mt-1 text-sm text-red-600">{errors.amount}</p>}
          </div>

          <Input className="sm:col-span-2" labelClassName={COMPACT_LABEL} label="Title" icon={Type}
            placeholder="e.g. Weekly groceries" value={form.title} maxLength={120} onChange={set('title')} error={errors.title}
            enterKeyHint="done" autoComplete="off" onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur() } }} />

          <div className="sm:col-span-2">
            <CategoryChips value={form.category} onChange={(category) => setForm((f) => ({ ...f, category }))} error={errors.category} />
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:col-span-2 sm:gap-4 [&>*]:min-w-0">
            <Input labelClassName="max-sm:sr-only" label="Date" type="date"
              value={form.date} onChange={set('date')} error={errors.date} min={earliestDate} />
            <ReceiptField value={receipt} onChange={setReceipt} existingPath={existingReceiptPath} disabled={submitting} />
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader className="hidden sm:flex" title="Who shares this?" description="Only the people ticked below owe anything for this expense. Everyone in the flat can still see it." />
        <CardBody className="space-y-2.5 max-sm:p-3 sm:space-y-4">
          <SplitTypeTabs value={form.splitType} onChange={(type) => setForm((f) => changeSplitType(f, type))} />
          <ParticipantSelector
            members={members} meId={meId} form={form} onChange={setForm} preview={preview} totalPaise={totalPaise}
            error={errors.participants ?? errors.split}
          />
        </CardBody>
      </Card>

      {/* Phones: a fixed Save bar, always in reach (hidden while the keyboard is up, see .keyboard-hide in index.css).
          Larger screens: the usual buttons under the form. */}
      <div className="keyboard-hide fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 px-4 pb-[calc(0.625rem+env(safe-area-inset-bottom))] pt-2.5 backdrop-blur sm:hidden">
        <Button type="submit" size="lg" className="w-full" loading={submitting}>{saveLabel}</Button>
      </div>
      <div className="hidden gap-3 sm:flex sm:justify-end">
        <Link to={cancelTo}><Button variant="secondary" disabled={submitting}>Cancel</Button></Link>
        <Button type="submit" size="lg" className="sm:min-w-44" loading={submitting}>{saveLabel}</Button>
      </div>
    </form>
  )
}
