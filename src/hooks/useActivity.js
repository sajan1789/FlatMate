import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import * as activityService from '../services/activityService'

export const activityKeys = { unread: (flatId) => ['activity-unread', flatId] }

/**
 * Unread new expenses for the open flat. Refreshed when the app opens or comes back to the foreground
 * (refetchOnWindowFocus) and whenever the flat's Realtime channel reports a change (useFlatRealtime).
 */
export const useUnreadActivity = (flatId) =>
  useQuery({
    queryKey: activityKeys.unread(flatId),
    queryFn: () => activityService.listUnreadActivity(flatId),
    enabled: Boolean(flatId),
    staleTime: 10_000,
  })

export function useMarkActivityRead(flatId) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (ids) => activityService.markActivityRead(flatId, ids),
    onSuccess: (_count, ids) => {
      // Drop them from the cached list at once (the badge clears without waiting), then confirm with the server.
      const done = new Set(ids)
      queryClient.setQueryData(activityKeys.unread(flatId), (old) => (old ? { ...old, ids: old.ids.filter((id) => !done.has(id)) } : old))
      queryClient.invalidateQueries({ queryKey: activityKeys.unread(flatId) })
    },
  })
}
