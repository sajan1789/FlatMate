import { Outlet } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import FlatProvider from '../context/FlatProvider'

/** Loads the user's flats once for everything inside the app. Keyed by user so nothing leaks between accounts. */
export default function FlatShell() {
  const { user } = useAuth()
  return (
    <FlatProvider key={user.id}>
      <Outlet />
    </FlatProvider>
  )
}
