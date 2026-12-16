import { useEffect, useState } from 'react'
import { RefreshCw, WifiOff } from 'lucide-react'
import Button from '../common/Button'
import { useOnlineStatus } from '../../hooks/useOnlineStatus'
import { UPDATE_EVENT, applyUpdate, hasWaitingUpdate } from '../../pwa/registerServiceWorker'

/** Offline notice and "new version" prompt. Stacked above the bottom navigation on phones. */
export default function StatusBanners({ aboveFormBar = false }) {
  const online = useOnlineStatus()
  const [updateReady, setUpdateReady] = useState(hasWaitingUpdate)
  useEffect(() => {
    const onReady = () => setUpdateReady(true)
    window.addEventListener(UPDATE_EVENT, onReady)
    return () => window.removeEventListener(UPDATE_EVENT, onReady)
  }, [])

  if (online && !updateReady) return null
  return (
    <div className={`pointer-events-none fixed inset-x-0 z-40 flex flex-col items-center gap-2 px-3 lg:bottom-4 ${aboveFormBar ? 'bottom-[calc(5.5rem+env(safe-area-inset-bottom))] sm:bottom-4' : 'bottom-[calc(5.25rem+env(safe-area-inset-bottom))]'}`}>
      {!online && (
        <div role="status" className="pointer-events-auto flex w-full max-w-md items-start gap-3 rounded-2xl bg-slate-900 px-4 py-3 text-sm text-white shadow-pop">
          <WifiOff className="mt-0.5 size-5 shrink-0" aria-hidden />
          <p><span className="font-semibold">You’re offline.</span> Nothing can be saved until you’re back online, so check your connection before adding expenses or payments.</p>
        </div>
      )}
      {updateReady && (
        <div role="status" className="pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-2xl bg-brand-700 px-4 py-3 text-sm text-white shadow-pop">
          <RefreshCw className="size-5 shrink-0" aria-hidden />
          <p className="flex-1">A new version of FlatMate is ready.</p>
          <Button size="sm" variant="secondary" onClick={applyUpdate}>Reload</Button>
        </div>
      )}
    </div>
  )
}
