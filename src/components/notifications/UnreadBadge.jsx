import { useUnreadActivity } from '../../hooks/useActivity'
import { useFlat } from '../../hooks/useFlat'
import { cn } from '../../utils/cn'

/**
 * Small red count on the Activity tab: expenses flatmates added that you haven't looked at yet, including
 * ones added while the app was closed (kept in the database, migration 013).
 */
export default function UnreadBadge({ className }) {
  const { activeFlatId } = useFlat()
  const count = useUnreadActivity(activeFlatId).data?.ids.length ?? 0
  if (!count) return null
  return (
    <span data-testid="unread-badge" className={cn('flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold leading-none text-white ring-2 ring-white', className)}>
      <span aria-hidden>{count > 9 ? '9+' : count}</span>
      <span className="sr-only">, {count} new {count === 1 ? 'expense' : 'expenses'}</span>
    </span>
  )
}
