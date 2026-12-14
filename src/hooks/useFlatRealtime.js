import { useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabaseClient'

const TABLES = ['expenses', 'settlements', 'flat_members']
const KEYS = (flatId) => [['expenses'], ['expense'], ['dashboard'], ['report'], ['balances', flatId], ['pairs', flatId], ['settlements', flatId], ['members', flatId], ['flats']]

/**
 * Keeps the open flat live: when anyone changes an expense, payment or membership,
 * the affected queries refetch. Row Level Security still decides what is delivered,
 * and the refetch goes through the normal secured reads, so the event is only a nudge.
 * Mount it with `key={flatId}` so state resets per flat. Returns 'connecting' | 'live' | 'offline' for a small status indicator.
 */
export function useFlatRealtime(flatId) {
  const queryClient = useQueryClient()
  const [status, setStatus] = useState('connecting')
  const timer = useRef(null)

  useEffect(() => {
    if (!flatId) return undefined
    // Several events often arrive together (an edit rewrites the expense and its shares): refresh once.
    const refresh = () => {
      clearTimeout(timer.current)
      timer.current = setTimeout(() => KEYS(flatId).forEach((queryKey) => queryClient.invalidateQueries({ queryKey })), 250)
    }
    const channel = supabase.channel(`flat:${flatId}`)
    TABLES.forEach((table) => channel.on('postgres_changes', { event: '*', schema: 'public', table, filter: `flat_id=eq.${flatId}` }, refresh))
    channel.subscribe((state) => {
      if (state === 'SUBSCRIBED') { setStatus('live'); refresh() } // refresh once on (re)connect to catch anything missed
      else if (state === 'CHANNEL_ERROR' || state === 'TIMED_OUT' || state === 'CLOSED') setStatus('offline')
    })
    return () => {
      clearTimeout(timer.current)
      supabase.removeChannel(channel)
    }
  }, [flatId, queryClient])

  return status
}
