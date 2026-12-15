/** Turns Supabase Auth errors into messages a person can act on. */

const BY_CODE = {
  invalid_credentials: 'Incorrect email or password.',
  email_not_confirmed: 'Please verify your email first. Check your inbox for the confirmation link.',
  user_already_exists: 'An account with this email already exists.',
  email_exists: 'An account with this email already exists.',
  email_address_not_authorized: 'This email can’t receive messages yet: the project uses Supabase’s built-in mailer, which only sends to team members. Configure custom SMTP to email anyone.',
  weak_password: 'That password is too weak. Use at least 8 characters with letters and numbers.',
  same_password: 'Your new password must be different from the old one.',
  over_request_rate_limit: 'Too many attempts. Please wait a minute and try again.',
  over_email_send_rate_limit: 'Too many emails requested. Please wait a few minutes and try again.',
  otp_expired: 'This link has expired or was already used. Request a new one.',
  email_address_invalid: 'That email address was not accepted. Check it and try again.',
  captcha_failed: 'The security check failed or expired. Please complete it again and retry.',
  signup_disabled: 'New sign-ups are currently disabled.',
  email_provider_disabled: 'Email sign-in is currently disabled.',
  reauthentication_needed: 'For security, please sign in again before changing your password.',
  session_expired: 'Your session expired. Please sign in again.',
  session_not_found: 'Your session expired. Please sign in again.',
  user_not_found: 'Your session is no longer valid. Please sign in again.',
}

export const GENERIC_ERROR = 'Something went wrong. Please try again.'

export function friendlyAuthError(error, fallback = GENERIC_ERROR) {
  if (!error) return null
  if (BY_CODE[error.code]) return BY_CODE[error.code]

  const message = String(error.message ?? '')
  if (error.name === 'AuthRetryableFetchError' || /failed to fetch|network|load failed/i.test(message)) {
    return 'Cannot reach the server. Check your internet connection and try again.'
  }
  if (error.status === 429) return BY_CODE.over_request_rate_limit
  if (/invalid login credentials/i.test(message)) return BY_CODE.invalid_credentials
  if (/already registered/i.test(message)) return BY_CODE.user_already_exists
  if (/email not confirmed/i.test(message)) return BY_CODE.email_not_confirmed
  if (/password should be at least|weak/i.test(message)) return BY_CODE.weak_password
  return fallback
}

/** True when a request failed because the user's token is no longer valid. */
export function isSessionExpiredError(error) {
  if (!error) return false
  if (['PGRST301', 'PGRST303', 'bad_jwt', 'session_expired', 'session_not_found'].includes(error.code)) return true
  return /jwt expired|invalid jwt|session.*(expired|not found)/i.test(String(error.message ?? ''))
}

/** Sign-in failed only because the email is not verified yet. */
export const isEmailNotConfirmed = (error) =>
  error?.code === 'email_not_confirmed' || /email not confirmed/i.test(String(error?.message ?? ''))
