import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { X } from 'lucide-react'
import Avatar from '../common/Avatar'
import { useAuth } from '../../hooks/useAuth'
import { useFlat } from '../../hooks/useFlat'
import { usePeople } from '../../hooks/useFlats'
import { dismissToast } from '../../notifications/expenseNotifications'
import { useNotificationState } from '../../notifications/useNotifications'
import { formatINR } from '../../utils/money'
import { personName } from '../../utils/people'

const SHOW_MS = 7000

/** "Ravi added an expense": a small card at the top of the screen. Hides itself after a few seconds. */
function Toast({ toast, people, meId, onOpen }) {
  useEffect(() => {
    const timer = setTimeout(() => dismissToast(toast.id), SHOW_MS)
    return () => clearTimeout(timer)
  }, [toast.id])

  const who = personName(people, toast.createdBy, meId)
  const person = people[toast.createdBy]
  const share = toast.myShare
  return (
    <li role="status" data-testid="expense-toast"
      className="pointer-events-auto flex w-full items-start gap-3 rounded-2xl border border-slate-200 bg-white/95 p-3 shadow-[0_12px_32px_-12px_rgb(15_23_42/0.35)] backdrop-blur animate-rise">
      <Avatar name={person?.name ?? who} src={person?.avatarUrl} size="md" />
      <button type="button" onClick={onOpen} className="min-w-0 flex-1 text-left">
        <p className="text-xs text-slate-500"><span className="font-semibold text-slate-700">{who}</span> added an expense</p>
        <p className="mt-0.5 flex items-baseline justify-between gap-2">
          <span className="truncate text-sm font-semibold text-slate-900">{toast.title}</span>
          <span className="shrink-0 text-sm font-semibold tabular-nums text-slate-900">{formatINR(toast.amountPaise)}</span>
        </p>
        <p className="mt-0.5 text-xs" data-testid="toast-share">
          {share === undefined ? <span className="text-slate-400">Working out your share…</span>
            : typeof share === 'number' ? <span className="font-semibold text-brand-700">Your share {formatINR(share)}</span>
              : share === null ? <span className="text-slate-500">You’re not part of this one</span> : <span className="text-slate-500">Tap to see the details</span>}
        </p>
      </button>
      <button type="button" onClick={() => dismissToast(toast.id)} aria-label="Dismiss notification"
        className="-m-1 flex size-9 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600">
        <X className="size-4" aria-hidden />
      </button>
    </li>
  )
}

/** Popups for expenses flatmates add while the app is open (only for the flat on screen). */
export default function ExpenseToasts() {
  const { user } = useAuth()
  const { activeFlatId } = useFlat()
  const people = usePeople(activeFlatId).data ?? {}
  const { toasts } = useNotificationState()
  const navigate = useNavigate()
  const visible = toasts.filter((t) => t.flatId === activeFlatId)
  if (!user || visible.length === 0) return null

  return (
    <section aria-label="Notifications" className="pointer-events-none fixed inset-x-0 top-0 z-50 flex justify-center px-3 pt-[calc(env(safe-area-inset-top)+0.75rem)] sm:justify-end sm:px-6 sm:pt-20">
      <ul className="flex w-full max-w-sm flex-col gap-2">
        {visible.map((toast) => (
          <Toast key={toast.id} toast={toast} people={people} meId={user.id}
            onOpen={() => { dismissToast(toast.id); navigate('/activity', { state: { open: toast.expenseId } }) }} />
        ))}
      </ul>
    </section>
  )
}
