import { useCallback, useState } from 'react'
import Captcha from '../components/auth/Captcha'
import { TURNSTILE_SITE_KEY } from '../lib/captchaConfig'

export const CAPTCHA_MESSAGE = 'Please complete the security check first.'

/**
 * Turnstile state for one form. Tokens are single use, so call reset() after every submit attempt,
 * success or failure: it mounts a fresh widget that produces a new token.
 * When VITE_TURNSTILE_SITE_KEY is not set, enabled is false, the widget is null and token is undefined.
 */
export function useCaptcha() {
  const enabled = Boolean(TURNSTILE_SITE_KEY)
  const [token, setToken] = useState(null)
  const [round, setRound] = useState(0)
  const reset = useCallback(() => { setToken(null); setRound((n) => n + 1) }, [])
  return {
    enabled,
    token: enabled ? token : undefined,
    /** True while a token is required but not yet available. */
    pending: enabled && !token,
    widget: enabled ? <Captcha key={round} onToken={setToken} /> : null,
    reset,
  }
}
