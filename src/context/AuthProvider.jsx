import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { queryClient } from '../lib/queryClient'
import { supabase } from '../lib/supabaseClient'
import * as authService from '../services/authService'
import { AuthContext } from './authContext'

/**
 * Single owner of the Supabase session.
 *  - Restores the stored session on load (`loading` is true until that is known).
 *  - Supabase refreshes tokens automatically; if refreshing fails (or the session
 *    is revoked elsewhere) it emits SIGNED_OUT, which we surface as `sessionExpired`.
 *  - Clears all cached server data whenever the signed-in user changes, so one
 *    person's data can never be shown to the next person on the same browser.
 */
export default function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [loading, setLoading] = useState(true)
  const [sessionExpired, setSessionExpired] = useState(false)
  const userInitiatedSignOut = useRef(false)
  const lastUserId = useRef(null)

  useEffect(() => {
    // Keep this callback synchronous: awaiting Supabase calls inside it can deadlock the client.
    const { data } = supabase.auth.onAuthStateChange((event, nextSession) => {
      const nextUserId = nextSession?.user?.id ?? null

      if (lastUserId.current && lastUserId.current !== nextUserId) queryClient.clear()
      if (event === 'SIGNED_OUT') {
        queryClient.clear()
        if (lastUserId.current && !userInitiatedSignOut.current) setSessionExpired(true)
        userInitiatedSignOut.current = false
      }
      if (nextSession) setSessionExpired(false)

      lastUserId.current = nextUserId
      setSession(nextSession)
      setLoading(false)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  const signOut = useCallback(async (options) => {
    userInitiatedSignOut.current = true
    try {
      await authService.signOut(options)
    } catch (error) {
      // Even if the server call failed (offline), end the session on this device.
      await supabase.auth.signOut({ scope: 'local' })
      throw error
    }
  }, [])

  const dismissExpired = useCallback(() => setSessionExpired(false), [])

  const value = useMemo(
    () => ({ session, user: session?.user ?? null, loading, sessionExpired, dismissExpired, signOut }),
    [session, loading, sessionExpired, dismissExpired, signOut],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
