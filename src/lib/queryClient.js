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
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: true,
      // Never retry permission / validation failures, only transient ones.
      retry: (failureCount, error) => failureCount < 2 && !(error?.code && String(error.code).startsWith('4')),
    },
    mutations: { retry: false },
  },
})
