import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Plus, Sparkles } from 'lucide-react'
import Button from '../../components/common/Button'
import PageHeader from '../../components/common/PageHeader'
import ExpenseBrowser from '../../components/expenses/ExpenseBrowser'
import { useMarkActivityRead, useUnreadActivity } from '../../hooks/useActivity'
import { useFlat } from '../../hooks/useFlat'

/**
 * Expenses flatmates added since you last looked (kept in the database, so ones added while the app was
 * closed count too). While this page is open: each of them is labelled "New" for this visit and marked
 * read on the server, by id. An expense that arrives while you are here is handled the same way.
 */
function useNewActivity(flatId) {
  const unread = useUnreadActivity(flatId)
  const mark = useMarkActivityRead(flatId)
  const [newIds, setNewIds] = useState(() => new Set())
  const pending = useRef(new Set()) // ids being marked right now: never send the same id twice at once
  const markRead = mark.mutate

  useEffect(() => {
    const fresh = (unread.data?.ids ?? []).filter((id) => !pending.current.has(id))
    if (fresh.length === 0) return
    fresh.forEach((id) => pending.current.add(id))
    setNewIds((prev) => new Set([...prev, ...fresh]))
    // If marking fails (e.g. offline) they simply stay unread and are tried again on the next refresh.
    markRead(fresh, { onSettled: () => fresh.forEach((id) => pending.current.delete(id)) })
  }, [unread.data, markRead])

  return newIds
}

function ActivityView({ flatId }) {
  const newIds = useNewActivity(flatId)
  const count = newIds.size
  return (
    <>
      <PageHeader
        title="Flat Activity"
        description="Every expense in the flat. Seeing one here doesn’t mean you owe anything for it."
        action={<Link to="/expenses/new" className="hidden sm:block"><Button icon={Plus}>Add expense</Button></Link>}
      />
      {count > 0 && (
        <p role="status" data-testid="new-activity" className="mb-3 inline-flex items-center gap-2 rounded-full bg-brand-50 px-3 py-1.5 text-sm font-medium text-brand-800 ring-1 ring-inset ring-brand-200">
          <Sparkles className="size-4 text-brand-600" aria-hidden />
          {count === 1 ? '1 new expense' : `${count} new expenses`} since your last visit
        </p>
      )}
      <ExpenseBrowser scope="all" showAddedBy newIds={newIds} emptyTitle="No expenses yet" emptyDescription="Add the first shared expense for your flat." />
    </>
  )
}

export default function ActivityPage() {
  const { activeFlatId } = useFlat()
  // A fresh "new this visit" list per flat.
  return <ActivityView key={activeFlatId} flatId={activeFlatId} />
}
