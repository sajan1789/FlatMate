import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { UserRound } from 'lucide-react'
import Alert from '../common/Alert'
import Button from '../common/Button'
import Card, { CardBody } from '../common/Card'
import Input from '../common/Input'
import { CATEGORIES, categoryMeta } from '../../utils/categories'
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
      <div ref={row} className="no-scrollbar relative -mx-3 flex gap-2 overflow-x-auto px-3 py-0.5 sm:-mx-0 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
        {CATEGORIES.map(({ value: v, label, icon: Icon, tone }) => (
          <label key={v} className="relative shrink-0 cursor-pointer">
            <input type="radio" name="category" value={v} checked={value === v} onChange={() => onChange(v)} className="peer sr-only" />
            <span className={cn(
              'flex h-10 items-center gap-2 rounded-full border py-1 pl-1 pr-3.5 text-sm font-medium transition-all',
              'peer-focus-visible:ring-2 peer-focus-visible:ring-brand-500 peer-focus-visible:ring-offset-1',
              value === v ? 'border-brand-600 bg-brand-50 text-brand-800 shadow-sm ring-1 ring-brand-600' : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 active:bg-slate-100',
            )}>
              <span className={cn('flex size-8 items-center justify-center rounded-full', value === v ? 'bg-brand-600 text-white' : tone)}><Icon className="size-4" aria-hidden /></span>{label}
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
  const amountInput = useRef(null)
  const memberIds = useMemo(() => members.map((m) => m.userId), [members])

  const preview = useMemo(() => previewShares(form), [form])
  // After the first submit attempt, errors update live as the user fixes them.
  // Dates in closed monthly cycles can't be used (the database refuses them too).
  const earliestDate = earliestOpenDate(todayISO())
  const errors = useMemo(() => (submitted ? validateExpenseForm(form, { memberIds, earliestDate }) : {}), [submitted, form, memberIds, earliestDate])
  const totalPaise = tryRupeesToPaise(form.amount) ?? 0
  const payer = form.paidBy === meId ? 'you' : members.find((m) => m.userId === form.paidBy)?.name ?? 'a former member'
  const { icon: CategoryIcon } = categoryMeta(form.category)
  // Display only: the person's own share from the same preview the split section shows (the database recomputes on save).
  const myShare = preview.status === 'ok' ? preview.shares?.[meId] : undefined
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
  const saveAmount = totalPaise > 0 && !errors.amount ? <span className="font-normal opacity-80"> · <span data-testid="amount-formatted">{formatINR(totalPaise)}</span></span> : null

  return (
    <form onSubmit={submit} noValidate className="grid max-w-3xl grid-cols-1 gap-2.5 sm:gap-5">
      {serverError && <Alert variant="error">{serverError}</Alert>}
      {hiddenProblem && <Alert variant="error">{hiddenProblem}</Alert>}

      {/* Amount first and large: it is what people think of first. */}
      <div>
        {/* Tapping anywhere on the card starts typing the amount (the field itself is only as wide as the number). */}
        <div onClick={(e) => { if (e.target === e.currentTarget || !e.target.closest('input,label')) amountInput.current?.focus() }} className={cn(
          'relative cursor-text overflow-hidden rounded-[var(--radius-card)] bg-gradient-to-br from-brand-600 via-brand-700 to-brand-900 px-4 pb-1 pt-2.5 text-white shadow-[0_12px_32px_-12px_rgb(29_78_216/0.6)] transition-shadow sm:px-6 sm:pb-5 sm:pt-4',
          'focus-within:ring-4', errors.amount ? 'ring-4 ring-red-300' : 'focus-within:ring-brand-300/60',
        )}>
          <span aria-hidden className="pointer-events-none absolute -right-10 -top-14 size-40 rounded-full bg-white/10" />
          <span aria-hidden className="pointer-events-none absolute -bottom-16 left-10 size-32 rounded-full bg-white/5" />
          <div className="relative flex items-center justify-between gap-2">
            <label htmlFor="expense-amount" className="sr-only">Amount</label>
            <p className="min-w-0 truncate text-xs text-brand-100 sm:text-sm" aria-live="polite">
              {totalPaise > 0 && !errors.amount
                ? (myShare != null ? <>Your share <strong className="font-semibold tabular-nums text-white">{formatINR(myShare)}</strong></> : 'You aren’t sharing this one')
                : 'How much was it?'}
            </p>
            <span className="inline-flex min-w-0 items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 text-xs font-semibold">
              <UserRound className="size-3.5 shrink-0" aria-hidden /><span className="truncate">Paid by {payer}</span>
            </span>
          </div>
          <div className="relative flex items-center justify-center gap-1">
            <span className="text-2xl font-semibold text-brand-200 sm:text-4xl" aria-hidden>₹</span>
            {/* The input sizes itself to its text (invisible copy in the same grid cell), so the ₹ stays next to the number. */}
            <span className={cn('inline-grid min-w-0 max-w-full font-bold tracking-tight tabular-nums', String(form.amount).length > 9 ? 'text-3xl [&>input]:text-3xl sm:text-4xl sm:[&>input]:text-4xl' : 'text-4xl [&>input]:text-4xl sm:text-5xl sm:[&>input]:text-5xl')}>
              <span aria-hidden className="invisible col-start-1 row-start-1 overflow-hidden whitespace-pre px-0.5">{form.amount || '0'}</span>
              <input
                id="expense-amount" inputMode="decimal" autoComplete="off" enterKeyHint="done" placeholder="0" size={1} ref={amountInput}
                value={form.amount} onChange={set('amount')} autoFocus={mode === 'create' && FINE_POINTER}
                aria-invalid={Boolean(errors.amount)} aria-describedby={errors.amount ? 'expense-amount-error' : undefined}
                className="col-start-1 row-start-1 h-11 w-full sm:h-14 min-w-0 bg-transparent px-0.5 text-white caret-white outline-none placeholder:text-white/40"
              />
            </span>
          </div>
        </div>
        {errors.amount && <p id="expense-amount-error" role="alert" className="mt-1 text-sm text-red-600">{errors.amount}</p>}
      </div>

      <Card>
        <CardBody className="grid gap-2.5 max-sm:p-3 sm:grid-cols-2 sm:gap-4 [&>*]:min-w-0">
          <Input className="sm:col-span-2" labelClassName="max-sm:sr-only" label="Title" icon={CategoryIcon}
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
        <CardBody className="space-y-2.5 max-sm:p-3 sm:space-y-4">
          <div className="flex items-baseline justify-between gap-2 max-sm:contents">
            <h2 className="text-base font-semibold text-slate-900 max-sm:sr-only">Split with</h2>
            <p className="truncate text-xs text-slate-500 max-sm:hidden">Only the people chosen owe anything. Everyone in the flat can still see it.</p>
          </div>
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
        <Button type="submit" size="lg" className="w-full" loading={submitting}>{saveLabel}{saveAmount}</Button>
      </div>
      <div className="hidden gap-3 sm:flex sm:justify-end">
        <Link to={cancelTo}><Button variant="secondary" disabled={submitting}>Cancel</Button></Link>
        <Button type="submit" size="lg" className="sm:min-w-44" loading={submitting}>{saveLabel}{saveAmount}</Button>
      </div>
    </form>
  )
}
