import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { CalendarDays, IndianRupee, Type } from 'lucide-react'
import Alert from '../common/Alert'
import Button from '../common/Button'
import Card, { CardBody, CardHeader } from '../common/Card'
import Input from '../common/Input'
import Select from '../common/Select'
import { CATEGORIES } from '../../utils/categories'
import { NOTES_MAX, changeSplitType, previewShares, toExpenseArgs, validateExpenseForm } from '../../utils/expenseForm'
import { tryRupeesToPaise } from '../../utils/money'
import ParticipantSelector from './ParticipantSelector'
import ReceiptField from './ReceiptField'
import SplitTypeTabs from './SplitTypeTabs'

/**
 * Shared by Add and Edit. All rules live in utils/expenseForm.js; the database
 * re-checks everything on save and recomputes the shares itself.
 */
export default function ExpenseForm({ members, meId, initialForm, mode, submitting, serverError, onSubmit, cancelTo, existingReceiptPath = null }) {
  const [form, setForm] = useState(initialForm)
  const [submitted, setSubmitted] = useState(false)
  const [receipt, setReceipt] = useState({ file: null, remove: false })
  const memberIds = useMemo(() => members.map((m) => m.userId), [members])

  const preview = useMemo(() => previewShares(form), [form])
  // After the first submit attempt, errors update live as the user fixes them.
  const errors = useMemo(() => (submitted ? validateExpenseForm(form, { memberIds }) : {}), [submitted, form, memberIds])
  const totalPaise = tryRupeesToPaise(form.amount) ?? 0

  const set = (field) => (event) => setForm((f) => ({ ...f, [field]: event.target.value }))

  const submit = (event) => {
    event.preventDefault()
    setSubmitted(true)
    if (Object.keys(validateExpenseForm(form, { memberIds })).length > 0) return
    onSubmit(toExpenseArgs(form), receipt)
  }

  return (
    <form onSubmit={submit} noValidate className="grid grid-cols-1 gap-6">
      {serverError && <Alert variant="error">{serverError}</Alert>}

      <Card>
        <CardHeader title="Details" />
        <CardBody className="grid gap-4 sm:grid-cols-2">
          <Input className="sm:col-span-2" label="Title" icon={Type} placeholder="e.g. Weekly groceries" value={form.title} maxLength={120}
            onChange={set('title')} error={errors.title} autoFocus={mode === 'create'} />
          <Input label="Amount (₹)" icon={IndianRupee} inputMode="decimal" placeholder="0.00" value={form.amount} onChange={set('amount')} error={errors.amount} />
          <Select label="Category" value={form.category} onChange={set('category')} error={errors.category}
            options={CATEGORIES.map((c) => ({ value: c.value, label: c.label }))} />
          <Select label="Paid by" value={form.paidBy} onChange={set('paidBy')} error={errors.paidBy}
            options={members.map((m) => ({ value: m.userId, label: m.userId === meId ? `${m.name} (you)` : m.name }))} />
          <Input label="Date" type="date" icon={CalendarDays} value={form.date} onChange={set('date')} error={errors.date} />
          <div className="sm:col-span-2">
            <label htmlFor="expense-notes" className="mb-1.5 block text-sm font-medium text-slate-700">Notes <span className="font-normal text-slate-500">(optional)</span></label>
            <textarea id="expense-notes" rows={2} value={form.notes} onChange={set('notes')} maxLength={NOTES_MAX}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 shadow-sm placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
              placeholder="Anything your flatmates should know" aria-invalid={Boolean(errors.notes)} />
            {errors.notes && <p role="alert" className="mt-1.5 text-sm text-red-600">{errors.notes}</p>}
          </div>
          <div className="sm:col-span-2">
            <ReceiptField value={receipt} onChange={setReceipt} existingPath={existingReceiptPath} disabled={submitting} />
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Who shares this?" description="Only the people ticked below owe anything for this expense. Everyone in the flat can still see it." />
        <CardBody className="space-y-4">
          <SplitTypeTabs value={form.splitType} onChange={(type) => setForm((f) => changeSplitType(f, type))} />
          <ParticipantSelector
            members={members} meId={meId} form={form} onChange={setForm} preview={preview} totalPaise={totalPaise}
            error={errors.participants ?? errors.split}
          />
        </CardBody>
      </Card>

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Link to={cancelTo}><Button variant="secondary" className="w-full sm:w-auto" disabled={submitting}>Cancel</Button></Link>
        <Button type="submit" size="lg" className="sm:min-w-44" loading={submitting}>{mode === 'edit' ? 'Save changes' : 'Add expense'}</Button>
      </div>
    </form>
  )
}
