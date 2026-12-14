import { Navigate, Outlet, useLocation } from 'react-router-dom'
import FullPageSpinner from '../components/common/FullPageSpinner'
import { useAuth } from '../hooks/useAuth'
import { postLoginPath } from './guard'

/** Login / register / forgot-password: signed-in users are sent into the app instead. */
export default function PublicOnlyRoute() {
  const { session, loading } = useAuth()
  const location = useLocation()
  if (loading) return <FullPageSpinner />
  if (session?.user?.email_confirmed_at) return <Navigate to={postLoginPath(location)} replace />
  return <Outlet />
}
