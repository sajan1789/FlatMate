import { useAuth } from '../../hooks/useAuth'
import { useFlat } from '../../hooks/useFlat'
import { useUnreadCount } from '../../notifications/useNotifications'
import { cn } from '../../utils/cn'

/** Small red count on the Activity tab: new expenses flatmates added that you haven't looked at yet. */
export default function UnreadBadge({ className }) {
  const { user } = useAuth()
  const { activeFlatId } = useFlat()
  const count = useUnreadCount(user?.id, activeFlatId)
  if (!count) return null
  return (
    <span data-testid="unread-badge" className={cn('flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold leading-none text-white ring-2 ring-white', className)}>
      <span aria-hidden>{count > 9 ? '9+' : count}</span>
      <span className="sr-only">, {count} new {count === 1 ? 'expense' : 'expenses'}</span>
    </span>
  )
}
