import { useCallback, useEffect, useRef } from 'react'
import { useLocation } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { Radio } from 'lucide-react'
import { useAuth } from '../../hooks/useAuth'
import { expenseKeys } from '../../hooks/useExpenses'
import { useFlat } from '../../hooks/useFlat'
import { useFlatRealtime } from '../../hooks/useFlatRealtime'
import { notifyNewExpense, setToastShare } from '../../notifications/expenseNotifications'
import * as expenseService from '../../services/expenseService'
import { participates, shareOf } from '../../utils/expenseForm'

const LABEL = { live: 'Live', connecting: 'Connecting…', offline: 'Offline: updates paused' }
const DOT = { live: 'bg-emerald-500', connecting: 'bg-amber-400', offline: 'bg-slate-400' }

/** Subscribes the open flat to live updates and shows a small status chip in the top bar. */
export default function RealtimeSync() {
  const { activeFlatId } = useFlat()
  return activeFlatId ? <FlatStatus key={activeFlatId} flatId={activeFlatId} /> : null
}

function FlatStatus({ flatId }) {
  const { user } = useAuth()
  const meId = user?.id
  const queryClient = useQueryClient()
  const { pathname } = useLocation()
  const path = useRef(pathname)
  useEffect(() => { path.current = pathname }, [pathname])
  // A flatmate added an expense: pop up a notification, then read the expense (with its shares) through the
  // normal secured query to show "your share". Reuses the query cache, so the Activity list doesn't refetch it.
  const onExpenseInsert = useCallback((row) => {
    const toast = notifyNewExpense({ row, meId, onActivityPage: path.current.startsWith('/activity') })
    if (!toast) return
    queryClient.fetchQuery({ queryKey: expenseKeys.one(toast.expenseId), queryFn: () => expenseService.getExpense(toast.expenseId), staleTime: 0 })
      .then((expense) => setToastShare(toast.expenseId, expense && participates(expense, meId) ? shareOf(expense, meId) : null))
      .catch(() => setToastShare(toast.expenseId, 'unknown')) // couldn't read it: show no share line rather than a wrong one
  }, [queryClient, meId])
  const status = useFlatRealtime(flatId, onExpenseInsert)
  return (
    <span role="status" aria-live="polite" data-testid="realtime-status" data-status={status} title={LABEL[status]}
      className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-slate-100 px-2 py-1 text-xs font-medium text-slate-600 md:px-2.5">
      <span className={`size-2 rounded-full ${DOT[status]} ${status === 'live' ? 'animate-pulse' : ''}`} aria-hidden />
      <Radio className="hidden size-3.5 md:block" aria-hidden />
      {/* phones: just the coloured dot; the words stay available to screen readers */}
      <span className="max-md:sr-only">{LABEL[status]}</span>
    </span>
  )
}
