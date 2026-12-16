import { QueryCache, QueryClient } from '@tanstack/react-query'
import { isSessionExpiredError } from '../utils/authErrors'
import { supabase } from './supabaseClient'

export const queryClient = new QueryClient({
  // If any request reveals the token is no longer valid, drop the local session;
  // AuthProvider then sends the user back to the login page.
  queryCache: new QueryCache({
    onError: (error) => {
      if (isSessionExpiredError(error)) supabase.auth.signOut({ scope: 'local' })
    },
  }),
  defaultOptions: {
    // 'always': try the request even when the browser says it is offline, so the screen shows a real error
    // (with Retry) instead of waiting forever. For writes this matters most: a payment or expense must fail
    // visibly while offline, never sit queued and run later without the person noticing.
    queries: {
      networkMode: 'always',
      staleTime: 30_000,
      refetchOnWindowFocus: true,
      // Never retry permission / validation failures, nor while the browser reports no connection (show the error + Retry at once).
      retry: (failureCount, error) => failureCount < 2 && navigator.onLine !== false && !(error?.code && String(error.code).startsWith('4')),
    },
    mutations: { retry: false, networkMode: 'always' },
  },
})
