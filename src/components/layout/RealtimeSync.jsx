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
    <span role="status" aria-live="polite" data-testid="realtime-status" data-status={status}
      className="hidden items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600 md:inline-flex">
      <span className={`size-2 rounded-full ${DOT[status]}`} aria-hidden />
      <Radio className="size-3.5" aria-hidden />{LABEL[status]}
    </span>
  )
}
