import { useCallback, useEffect, useState } from 'react'

/** Counts down `seconds` after start() is called. Used to throttle "resend email" buttons. */
export function useCooldown(seconds = 60) {
  const [remaining, setRemaining] = useState(0)
  useEffect(() => {
    if (remaining <= 0) return undefined
    const timer = setTimeout(() => setRemaining((r) => r - 1), 1000)
    return () => clearTimeout(timer)
  }, [remaining])
  const start = useCallback(() => setRemaining(seconds), [seconds])
  return { remaining, active: remaining > 0, start }
}
