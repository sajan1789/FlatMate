import { Radio } from 'lucide-react'
import { useFlat } from '../../hooks/useFlat'
import { useFlatRealtime } from '../../hooks/useFlatRealtime'

const LABEL = { live: 'Live', connecting: 'Connecting…', offline: 'Offline: updates paused' }
const DOT = { live: 'bg-emerald-500', connecting: 'bg-amber-400', offline: 'bg-slate-400' }

/** Subscribes the open flat to live updates and shows a small status chip in the top bar. */
export default function RealtimeSync() {
  const { activeFlatId } = useFlat()
  return activeFlatId ? <FlatStatus key={activeFlatId} flatId={activeFlatId} /> : null
}

function FlatStatus({ flatId }) {
  const status = useFlatRealtime(flatId)
  return (
    <span role="status" aria-live="polite" data-testid="realtime-status" data-status={status} title={LABEL[status]}
      className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-slate-100 px-2 py-1 text-xs font-medium text-slate-600 md:px-2.5">
      <span className={`size-2 rounded-full ${DOT[status]} ${status === 'live' ? 'animate-pulse' : ''}`} aria-hidden />
      <Radio className="hidden size-3.5 md:block" aria-hidden />
      {/* phones: just the coloured dot; the words stay available to screen readers */}
      <span className="max-md:sr-only">{LABEL[status]}</span>
    </span>
  )
}
