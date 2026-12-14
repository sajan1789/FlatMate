import { useCallback, useMemo, useState } from 'react'
import { useAuth } from '../hooks/useAuth'
import { useMyFlats } from '../hooks/useFlats'
import { resolveActiveFlatId } from '../utils/flatRules'
import { FlatContext } from './flatContext'

const storageKey = (userId) => `flatmate.activeFlat.${userId}`
const read = (key) => { try { return localStorage.getItem(key) } catch { return null } }
const write = (key, value) => { try { localStorage.setItem(key, value) } catch { /* private mode: just don't remember */ } }

/** The signed-in user's flats and which one is active. The choice is remembered per user on this device. */
export default function FlatProvider({ children }) {
  const { user } = useAuth()
  const query = useMyFlats()
  const [storedId, setStoredId] = useState(() => read(storageKey(user.id)))

  const flats = useMemo(() => query.data ?? [], [query.data])
  const activeFlatId = resolveActiveFlatId(flats, storedId)
  const activeFlat = flats.find((flat) => flat.id === activeFlatId) ?? null

  const setActiveFlatId = useCallback((id) => {
    write(storageKey(user.id), id)
    setStoredId(id)
  }, [user.id])

  const value = useMemo(
    () => ({
      flats, activeFlat, activeFlatId, setActiveFlatId,
      isAdmin: activeFlat?.myRole === 'admin',
      loading: query.isLoading, error: query.error, refetch: query.refetch,
    }),
    [flats, activeFlat, activeFlatId, setActiveFlatId, query.isLoading, query.error, query.refetch],
  )
  return <FlatContext.Provider value={value}>{children}</FlatContext.Provider>
}
