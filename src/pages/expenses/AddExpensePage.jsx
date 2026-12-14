import { useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import PageHeader from '../../components/common/PageHeader'
import Spinner from '../../components/common/Spinner'
import ExpenseForm from '../../components/expenses/ExpenseForm'
import { useAuth } from '../../hooks/useAuth'
import { useCreateExpense } from '../../hooks/useExpenses'
import { useFlat } from '../../hooks/useFlat'
import { useMembers } from '../../hooks/useFlats'
import { discardReceipt, uploadReceipt } from '../../services/receiptService'
import { friendlyApiError } from '../../utils/apiErrors'
import { emptyForm } from '../../utils/expenseForm'

export default function AddExpensePage() {
  const { user } = useAuth()
  const { activeFlatId } = useFlat()
  const navigate = useNavigate()
  const members = useMembers(activeFlatId)
  const create = useCreateExpense()
  // One key per form visit: a double-click or retry can never create two expenses.
  const idempotencyKey = useRef(crypto.randomUUID())
  const initial = useMemo(() => (members.data ? emptyForm({ memberIds: members.data.map((m) => m.userId), meId: user.id }) : null), [members.data, user.id])

  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState(null)
  // Upload first so the expense row can point at the file. If saving then fails, the new file is removed again.
  const submit = async (args, receipt) => {
    setUploadError(null)
    let path = null
    if (receipt?.file) {
      setUploading(true)
      try { path = await uploadReceipt(activeFlatId, receipt.file) } catch (error) {
        setUploading(false); setUploadError(friendlyApiError(error, 'The receipt couldn’t be uploaded. Try again or remove it.')); return
      }
      setUploading(false)
    }
    create.mutate(
      { flatId: activeFlatId, args: { ...args, p_receipt_path: path }, idempotencyKey: idempotencyKey.current },
      {
        onSuccess: () => navigate('/activity', { state: { saved: 'Expense added.' } }),
        // Only when the server definitely refused (has an error code). After a dropped connection the expense may exist, so keep the file.
        onError: (error) => { if (path && error?.code) discardReceipt(path) },
      },
    )
  }

  return (
    <>
      <PageHeader title="Add expense" description="Record something you paid for and choose who shares it." />
      {!initial ? <Spinner label="Loading members" /> : (
        <ExpenseForm members={members.data} meId={user.id} initialForm={initial} mode="create" submitting={create.isPending || uploading}
          serverError={uploadError ?? (create.isError ? friendlyApiError(create.error) : null)} onSubmit={submit} cancelTo="/activity" />
      )}
    </>
  )
}
