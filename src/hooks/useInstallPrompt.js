import { useCallback, useEffect, useState } from 'react'

const isStandalone = () => window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent)

/**
 * "Install app" support. Chrome/Android gives us a one-tap prompt; iPhone only allows Share → Add to Home Screen,
 * so for iOS we expose a hint instead.
 */
export function useInstallPrompt() {
  const [deferred, setDeferred] = useState(null)
  const [installed, setInstalled] = useState(() => isStandalone())

  useEffect(() => {
    const onPrompt = (event) => { event.preventDefault(); setDeferred(event) }
    const onInstalled = () => { setInstalled(true); setDeferred(null) }
    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', onInstalled)
    return () => { window.removeEventListener('beforeinstallprompt', onPrompt); window.removeEventListener('appinstalled', onInstalled) }
  }, [])

  const install = useCallback(async () => {
    if (!deferred) return
    deferred.prompt()
    await deferred.userChoice.catch(() => {})
    setDeferred(null)
  }, [deferred])

  return { installed, canInstall: Boolean(deferred) && !installed, iosHint: isIOS() && !installed, install }
}
