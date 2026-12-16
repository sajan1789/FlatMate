import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Lock, SearchX } from 'lucide-react'
import Alert from '../../components/common/Alert'
import Button from '../../components/common/Button'
import Card from '../../components/common/Card'
import EmptyState from '../../components/common/EmptyState'
import PageHeader from '../../components/common/PageHeader'
import FormScreenHeader from '../../components/layout/FormScreenHeader'
import Spinner from '../../components/common/Spinner'
import ExpenseForm from '../../components/expenses/ExpenseForm'
import { useAuth } from '../../hooks/useAuth'
import { useExpense, useUpdateExpense } from '../../hooks/useExpenses'
import { useFlat } from '../../hooks/useFlat'
import { useMembers, usePeople } from '../../hooks/useFlats'
import { discardReceipt, uploadReceipt } from '../../services/receiptService'
import { friendlyApiError } from '../../utils/apiErrors'
import { formFromExpense, todayISO } from '../../utils/expenseForm'
import { isLockedDate } from '../../utils/cycle'
import { canChangeExpense, involvesFormerMember } from '../../utils/people'

export default function EditExpensePage() {
  const { id } = useParams()
  const { user } = useAuth()
  const { activeFlatId, isAdmin } = useFlat()
  const navigate = useNavigate()
  const expense = useExpense(id)
  const members = useMembers(activeFlatId)
  const people = usePeople(activeFlatId)
  const update = useUpdateExpense()
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState(null)
  const initial = useMemo(() => (expense.data ? formFromExpense(expense.data) : null), [expense.data])

  const header = <FormScreenHeader title="Edit expense" backTo="/activity" />
  if (expense.isLoading || members.isLoading || people.isLoading) return <>{header}<Spinner label="Loading expense" /></>
  const e = expense.data
  if (!e || e.flatId !== activeFlatId) {
    return <>{header}<Card><EmptyState icon={SearchX} title="Expense not found" description="It may have been deleted, or it belongs to another flat." action={<Link to="/activity"><Button>Back to activity</Button></Link>} /></Card></>
  }
  const blocked = !canChangeExpense(e, user.id, isAdmin)
    ? 'Only the person who added this expense, or a flat admin, can change it.'
    : involvesFormerMember(e, people.data ?? {}) ? 'Someone in this expense has left the flat, so it is kept as a read-only record.'
      : isLockedDate(e.expenseDate, todayISO()) ? 'This expense belongs to a closed monthly cycle, so it can no longer be changed. Past cycles stay exactly as they were.' : null
  if (blocked) {
    return <>{header}<Card><EmptyState icon={Lock} title="This expense can’t be edited" description={blocked} action={<Link to="/activity"><Button>Back to activity</Button></Link>} /></Card></>
  }

  const conflict = update.isError && /changed|updated|stale|conflict/i.test(update.error?.message ?? '')
  const submit = async (args, receipt) => {
    setUploadError(null)
    let receiptPath = e.receiptPath // keep what is there unless the user replaced or removed it
    let uploaded = null
    if (receipt?.file) {
      setUploading(true)
      try { uploaded = await uploadReceipt(activeFlatId, receipt.file) } catch (error) {
        setUploading(false); setUploadError(friendlyApiError(error, 'The receipt couldn’t be uploaded. Try again or remove it.')); return
      }
      setUploading(false)
      receiptPath = uploaded
    } else if (receipt?.remove) receiptPath = null
    update.mutate(
      { expenseId: e.id, flatId: activeFlatId, args, receiptPath, expectedUpdatedAt: e.updatedAt },
      {
        onSuccess: () => navigate('/activity', { state: { saved: 'Expense updated.' } }),
        onError: (error) => { if (uploaded && error?.code) discardReceipt(uploaded) },
      },
    )
  }

  return (
    <>
      {header}
      <div className="max-sm:hidden"><PageHeader title="Edit expense" description="Shares are recalculated and balances update straight away." /></div>
      {conflict && <Alert variant="warning" className="mb-4">Someone else changed this expense while you were editing. Reload to see the latest version.</Alert>}
      <ExpenseForm members={members.data} meId={user.id} initialForm={initial} mode="edit" submitting={update.isPending || uploading} existingReceiptPath={e.receiptPath}
        serverError={uploadError ?? (update.isError ? friendlyApiError(update.error) : null)} onSubmit={submit} cancelTo="/activity" />
    </>
  )
}
