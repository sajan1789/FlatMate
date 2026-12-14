import { Navigate, Outlet, useLocation } from 'react-router-dom'
import FullPageSpinner from '../components/common/FullPageSpinner'
import VerifyEmailPage from '../pages/auth/VerifyEmailPage'
import { useAuth } from '../hooks/useAuth'
import { resolveGuard } from './guard'

/** Wraps every page that needs a signed-in, verified user. */
export default function ProtectedRoute() {
  const { session, loading } = useAuth()
  const location = useLocation()

  switch (resolveGuard({ loading, session })) {
    case 'loading':
      return <FullPageSpinner label="Restoring your session" />
    case 'login':
      return <Navigate to="/login" replace state={{ from: location }} />
    case 'verify':
      return <VerifyEmailPage />
    default:
      return <Outlet />
  }
}
