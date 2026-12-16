import { createBrowserRouter, Navigate } from 'react-router-dom'
import AppLayout from '../components/layout/AppLayout'
import AuthLayout from '../components/layout/AuthLayout'
import ErrorPage from '../pages/ErrorPage'
import FullPageSpinner from '../components/common/FullPageSpinner'
import LoginPage from '../pages/auth/LoginPage'
import FlatShell from './FlatShell'
import ProtectedRoute from './ProtectedRoute'
import PublicOnlyRoute from './PublicOnlyRoute'
import RequireFlat from './RequireFlat'

/** Each page is its own chunk, downloaded when first visited (keeps the first load small). */
const page = (load) => async () => ({ Component: (await load()).default })

const shared = { errorElement: <ErrorPage />, hydrateFallbackElement: <FullPageSpinner /> }

export const router = createBrowserRouter([
  // Signed-out screens
  {
    ...shared,
    element: <AuthLayout />,
    children: [
      {
        element: <PublicOnlyRoute />,
        children: [
          { path: '/login', element: <LoginPage /> },
          { path: '/register', lazy: page(() => import('../pages/auth/RegisterPage')) },
          { path: '/forgot-password', lazy: page(() => import('../pages/auth/ForgotPasswordPage')) },
        ],
      },
      // Reached from emails; must work whether or not a session exists.
      { path: '/auth/callback', lazy: page(() => import('../pages/auth/AuthCallbackPage')) },
      { path: '/reset-password', lazy: page(() => import('../pages/auth/ResetPasswordPage')) },
    ],
  },
  // Everything else needs a verified, signed-in user (and knows their flats)
  {
    ...shared,
    element: <ProtectedRoute />,
    children: [
      {
        element: <FlatShell />,
        children: [
          {
            element: <AppLayout />,
            children: [
              // Pages that work without a flat
              { path: '/settings', lazy: page(() => import('../pages/settings/SettingsPage')), handle: { title: 'Settings' } },
              { path: '/flats/new', lazy: page(() => import('../pages/flats/CreateFlatPage')), handle: { title: 'Create a flat' } },
              { path: '/join', lazy: page(() => import('../pages/flats/JoinFlatPage')), handle: { title: 'Join a flat' } },
              { path: '/join/:code', lazy: page(() => import('../pages/flats/JoinFlatPage')), handle: { title: 'Join a flat' } },
              // Pages inside a flat: with none, the user is guided to create or join one
              {
                element: <RequireFlat />,
                children: [
                  { path: '/', lazy: page(() => import('../pages/dashboard/DashboardPage')), handle: { title: 'Dashboard' } },
                  { path: '/dashboard', element: <Navigate to="/" replace /> },
                  { path: '/expenses/new', lazy: page(() => import('../pages/expenses/AddExpensePage')), handle: { title: 'Add expense', focus: true } },
                  { path: '/expenses/:id/edit', lazy: page(() => import('../pages/expenses/EditExpensePage')), handle: { title: 'Edit expense', focus: true } },
                  { path: '/my-expenses', lazy: page(() => import('../pages/expenses/MyExpensesPage')), handle: { title: 'My Expenses' } },
                  { path: '/activity', lazy: page(() => import('../pages/expenses/ActivityPage')), handle: { title: 'Flat Activity' } },
                  { path: '/balances', lazy: page(() => import('../pages/balances/BalancesPage')), handle: { title: 'Balances' } },
                  { path: '/reports', lazy: page(() => import('../pages/reports/ReportsPage')), handle: { title: 'Reports' } },
                  { path: '/history', lazy: page(() => import('../pages/history/HistoryPage')), handle: { title: 'Monthly history' } },
                  { path: '/flat', lazy: page(() => import('../pages/flats/FlatPage')), handle: { title: 'Flat & members' } },
                ],
              },
              { path: '*', lazy: page(() => import('../pages/NotFoundPage')), handle: { title: 'Not found' } },
            ],
          },
        ],
      },
    ],
  },
])
