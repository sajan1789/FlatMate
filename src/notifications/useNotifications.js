import { useSyncExternalStore } from 'react'
import { getSnapshot, subscribe } from './expenseNotifications'

export const useNotificationState = () => useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
