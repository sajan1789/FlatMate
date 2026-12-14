import { isRouteErrorResponse, Link, useRouteError } from 'react-router-dom'
import { TriangleAlert } from 'lucide-react'
import Button from '../components/common/Button'
import Logo from '../components/common/Logo'

/** A failed page load (often a new version was deployed while the tab was open) or an unexpected crash. */
const isStaleChunk = (error) => /dynamically imported module|importing a module script|Loading chunk|Failed to fetch dynamically/i.test(String(error?.message ?? ''))

export default function ErrorPage() {
  const error = useRouteError()
  const stale = isStaleChunk(error)
  const notFound = isRouteErrorResponse(error) && error.status === 404
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-5 bg-slate-50 px-6 text-center">
      <Logo />
      <span className="flex size-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-600"><TriangleAlert className="size-7" aria-hidden /></span>
      <div className="max-w-md">
        <h1 className="text-xl font-semibold text-slate-900">{stale ? 'A new version is available' : notFound ? 'Page not found' : 'Something went wrong'}</h1>
        <p className="mt-2 text-sm text-slate-600">
          {stale ? 'FlatMate was updated while this page was open. Reload to continue; nothing you saved is lost.'
            : 'This page couldn’t be shown. Your data is safe. Try reloading, or head back to the dashboard.'}
        </p>
      </div>
      <div className="flex gap-3">
        <Button onClick={() => window.location.reload()}>Reload</Button>
        <Link to="/"><Button variant="secondary">Go to dashboard</Button></Link>
      </div>
    </div>
  )
}
