import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { CloudOff, Plus, ReceiptText } from 'lucide-react'
import Alert from '../common/Alert'
import Button from '../common/Button'
import Card from '../common/Card'
import ConfirmDialog from '../common/ConfirmDialog'
import EmptyState from '../common/EmptyState'
import Spinner from '../common/Spinner'
import { useAuth } from '../../hooks/useAuth'
import { useDebounced } from '../../hooks/useDebounced'
import { useDeleteExpense, useExpenseList } from '../../hooks/useExpenses'
import { useFlat } from '../../hooks/useFlat'
import { usePeople } from '../../hooks/useFlats'
import { friendlyApiError } from '../../utils/apiErrors'
import { canChangeExpense, involvesFormerMember } from '../../utils/people'
import ActivityExpenseCard from './ActivityExpenseCard'
import ExpenseCard from './ExpenseCard'
import ExpenseDetailModal from './ExpenseDetailModal'
import ExpenseFilters from './ExpenseFilters'
import { EMPTY_FILTERS } from './filters'
import { isLockedDate } from '../../utils/cycle'
import { todayISO } from '../../utils/expenseForm'

/**
 * Filterable, paginated expense list with a detail dialog and delete.
 * scope 'mine'  -> only expenses the viewer shares (My Expenses)
 * scope 'all'   -> every expense in the flat (Flat Activity)
 */
export default function ExpenseBrowser({ scope, emptyTitle, emptyDescription, showAddedBy = false, newIds = null }) {
  const { user } = useAuth()
  const { activeFlatId, isAdmin } = useFlat()
  const location = useLocation()
  const [filters, setFilters] = useState(EMPTY_FILTERS)
  const [selectedId, setSelectedId] = useState(location.state?.open ?? null) // the dashboard can open an expense directly
  // A notification's "View" can open another expense while this page is already showing.
  const [openedFrom, setOpenedFrom] = useState(location.key)
  if (openedFrom !== location.key) {
    setOpenedFrom(location.key)
    if (location.state?.open) setSelectedId(location.state.open)
  }
  const [toDelete, setToDelete] = useState(null)

  // Typing shouldn't fire a request per keystroke.
  const search = useDebounced(filters.search.trim(), 300)
  const clean = { search: search || undefined, category: filters.category || undefined, paidBy: filters.paidBy || undefined, from: filters.from || undefined, to: filters.to || undefined }
  const query = useExpenseList({ flatId: activeFlatId, scope, userId: user.id, filters: clean })
  const peopleQuery = usePeople(activeFlatId)
  const remove = useDeleteExpense()

  const people = peopleQuery.data ?? {}
  const activeMembers = Object.values(people).filter((p) => p.status === 'active')
  const expenses = query.data?.pages.flat() ?? []
  const selected = expenses.find((e) => e.id === selectedId) ?? null
  const filtered = Boolean(clean.search || clean.category || clean.paidBy || clean.from || clean.to)

  const closeDelete = () => { setToDelete(null); remove.reset() }

  // Read-only when someone in it has left, or when it belongs to a closed monthly cycle (the database enforces both).
  const lockReason = (expense) =>
    involvesFormerMember(expense, people) ? 'Someone in this expense has left the flat, so it is kept as a read-only record.'
      : isLockedDate(expense.expenseDate, todayISO()) ? 'This expense belongs to a closed monthly cycle, so it can no longer be changed.' : false

  return (
    <>
      {location.state?.saved && <Alert variant="success" className="mb-4">{location.state.saved}</Alert>}
      <ExpenseFilters filters={filters} onChange={setFilters} members={activeMembers} meId={user.id} />

      <Card className="overflow-hidden">
        {query.isLoading && <Spinner label="Loading expenses" />}
        {query.isError && (
          <EmptyState icon={CloudOff} title="Couldn’t load expenses" description={friendlyApiError(query.error)}
            action={<Button onClick={() => query.refetch()}>Retry</Button>} />
        )}
        {query.isSuccess && expenses.length === 0 && (
          <EmptyState
            icon={ReceiptText}
            title={filtered ? 'No expenses match these filters' : emptyTitle}
            description={filtered ? 'Try different search words, category, person or dates.' : emptyDescription}
            action={filtered
              ? <Button variant="secondary" onClick={() => setFilters(EMPTY_FILTERS)}>Clear filters</Button>
              : <Link to="/expenses/new"><Button icon={Plus}>Add expense</Button></Link>}
          />
        )}
        {expenses.length > 0 && (
          <ul className="divide-y divide-slate-100">
            {expenses.map((expense) => (
              <li key={expense.id}>
                {showAddedBy
                  ? <ActivityExpenseCard expense={expense} people={people} meId={user.id} isNew={Boolean(newIds?.has(expense.id))} onClick={() => setSelectedId(expense.id)} />
                  : <ExpenseCard expense={expense} people={people} meId={user.id} onClick={() => setSelectedId(expense.id)} />}
              </li>
            ))}
          </ul>
        )}
        {query.hasNextPage && (
          <div className="border-t border-slate-100 p-3 text-center">
            <Button variant="secondary" onClick={() => query.fetchNextPage()} loading={query.isFetchingNextPage}>Load more</Button>
          </div>
        )}
      </Card>

      <ExpenseDetailModal
        expense={selected}
        people={people}
        meId={user.id}
        activeMembers={activeMembers}
        canChange={selected ? canChangeExpense(selected, user.id, isAdmin) : false}
        locked={selected ? lockReason(selected) : false}
        editPath={selected ? `/expenses/${selected.id}/edit` : '/'}
        onClose={() => setSelectedId(null)}
        onDelete={() => { setToDelete(selected); setSelectedId(null) }}
      />
      <ConfirmDialog
        open={Boolean(toDelete)}
        title={`Delete “${toDelete?.title}”?`}
        message="It will be removed from everyone’s balances right away. The change is kept in the flat’s audit history."
        confirmLabel="Delete expense"
        danger
        loading={remove.isPending}
        error={remove.isError ? friendlyApiError(remove.error) : null}
        onCancel={closeDelete}
        onConfirm={() => remove.mutate({ expenseId: toDelete.id, flatId: activeFlatId }, { onSuccess: closeDelete })}
      />
    </>
  )
}
