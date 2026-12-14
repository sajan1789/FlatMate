import Spinner from './Spinner'

export default function FullPageSpinner({ label = 'Loading' }) {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-slate-50">
      <Spinner label={label} />
    </div>
  )
}
