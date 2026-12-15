import { useEffect, useRef, useState } from 'react'

import { TURNSTILE_SITE_KEY } from '../../lib/captchaConfig'

/** Cloudflare Turnstile widget. Renders nothing visible until the script has loaded. */

let scriptPromise = null
function loadTurnstile() {
  if (window.turnstile) return Promise.resolve(window.turnstile)
  scriptPromise ??= new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
    script.async = true
    script.onload = () => resolve(window.turnstile)
    script.onerror = () => { scriptPromise = null; script.remove(); reject(new Error('captcha script blocked')) }
    document.head.appendChild(script)
  })
  return scriptPromise
}

export default function Captcha({ onToken }) {
  const container = useRef(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let widgetId
    let cancelled = false
    loadTurnstile()
      .then((turnstile) => {
        if (cancelled || !container.current) return
        widgetId = turnstile.render(container.current, {
          sitekey: TURNSTILE_SITE_KEY,
          theme: 'light',
          callback: (token) => { setFailed(false); onToken(token) },
          'expired-callback': () => onToken(null),
          'error-callback': () => { onToken(null); setFailed(true) },
        })
      })
      .catch(() => setFailed(true))
    return () => {
      cancelled = true
      if (widgetId !== undefined) window.turnstile?.remove(widgetId)
    }
  }, [onToken])

  return (
    <div>
      <div ref={container} className="flex min-h-[65px] justify-center" data-testid="captcha" />
      {failed && (
        <p role="alert" className="mt-1 text-center text-sm text-red-600">
          The security check could not load. Disable ad blockers for this site, or reload the page.
        </p>
      )}
    </div>
  )
}
