import { useSyncExternalStore } from 'react'
import { getSnapshot, subscribe, unreadKey } from './expenseNotifications'

export const useNotificationState = () => useSyncExternalStore(subscribe, getSnapshot, getSnapshot)

/** Unread new expenses in this flat (added by others while the app was open, not yet seen on Flat Activity). */
export function useUnreadCount(userId, flatId) {
  const { unread } = useNotificationState()
  return userId && flatId ? unread[unreadKey(userId, flatId)] ?? 0 : 0
}
