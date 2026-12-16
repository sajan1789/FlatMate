import { describe, expect, it } from 'vitest'
import { GENERIC_ERROR, friendlyAuthError, isEmailNotConfirmed, isSessionExpiredError } from './authErrors'
import { readAuthUrlError } from './authUrl'
import { postLoginPath, resolveGuard } from '../routes/guard'

describe('friendlyAuthError', () => {
  it('maps known codes', () => {
    expect(friendlyAuthError({ code: 'invalid_credentials' })).toMatch(/Incorrect email or password/)
    expect(friendlyAuthError({ code: 'user_already_exists' })).toMatch(/already exists/)
    expect(friendlyAuthError({ code: 'weak_password' })).toMatch(/too weak/)
    expect(friendlyAuthError({ code: 'over_email_send_rate_limit' })).toMatch(/Too many/)
    expect(friendlyAuthError({ code: 'email_address_not_authorized' })).toMatch(/custom SMTP/)
  })
  it('falls back on message text, status and network failures', () => {
    expect(friendlyAuthError({ message: 'Invalid login credentials' })).toMatch(/Incorrect/)
    expect(friendlyAuthError({ message: 'User already registered' })).toMatch(/already exists/)
    expect(friendlyAuthError({ status: 429, message: 'x' })).toMatch(/Too many/)
    expect(friendlyAuthError({ name: 'AuthRetryableFetchError', message: 'Failed to fetch' })).toMatch(/Cannot reach the server/)
  })
  it('never leaks raw unknown messages', () => {
    expect(friendlyAuthError({ message: 'pg: relation "secret" does not exist' })).toBe(GENERIC_ERROR)
    expect(friendlyAuthError(null)).toBeNull()
  })
})

describe('session helpers', () => {
  it('detects expired-token errors', () => {
    expect(isSessionExpiredError({ code: 'PGRST301', message: 'JWT expired' })).toBe(true)
    expect(isSessionExpiredError({ message: 'JWT expired' })).toBe(true)
    expect(isSessionExpiredError({ code: 'session_not_found' })).toBe(true)
    expect(isSessionExpiredError({ code: '42501', message: 'permission denied' })).toBe(false)
    expect(isSessionExpiredError(null)).toBe(false)
  })
  it('detects unverified email', () => {
    expect(isEmailNotConfirmed({ code: 'email_not_confirmed' })).toBe(true)
    expect(isEmailNotConfirmed({ message: 'Email not confirmed' })).toBe(true)
    expect(isEmailNotConfirmed({ code: 'invalid_credentials' })).toBe(false)
  })
})

describe('readAuthUrlError', () => {
  it('reads errors from the query string and the hash', () => {
    expect(readAuthUrlError({ search: '?error=access_denied&error_code=otp_expired&error_description=Link+expired', hash: '' }))
      .toEqual({ code: 'otp_expired', description: 'Link expired' })
    expect(readAuthUrlError({ search: '', hash: '#error=access_denied&error_code=otp_expired' }).code).toBe('otp_expired')
  })
  it('returns null for a clean URL', () => {
    expect(readAuthUrlError({ search: '?code=abc', hash: '' })).toBeNull()
  })
})

describe('route guard', () => {
  const verified = { user: { email_confirmed_at: '2026-01-01T00:00:00Z' } }
  it('never decides while the session is loading', () => expect(resolveGuard({ loading: true, session: null })).toBe('loading'))
  it('sends anonymous users to login', () => expect(resolveGuard({ loading: false, session: null })).toBe('login'))
  it('holds unverified users on the verify screen', () => expect(resolveGuard({ loading: false, session: { user: {} } })).toBe('verify'))
  it('allows verified users', () => expect(resolveGuard({ loading: false, session: verified })).toBe('allow'))

  it('returns to the originally requested page, but only internal paths', () => {
    expect(postLoginPath({ state: { from: { pathname: '/balances', search: '?x=1' } } })).toBe('/balances?x=1')
    expect(postLoginPath({ state: { from: { pathname: '//evil.com' } } })).toBe('/')
    expect(postLoginPath({ state: { from: { pathname: 'https://evil.com' } } })).toBe('/')
    expect(postLoginPath({ state: { from: { pathname: '/login' } } })).toBe('/')
    expect(postLoginPath({})).toBe('/')
  })
})

describe('database messages that mentioned "settle up" are reworded', () => {
  it('explains how to clear a balance without a Settle Up feature', async () => {
    const { friendlyApiError } = await import('./apiErrors')
    expect(friendlyApiError({ code: 'P0001', message: 'You still have an outstanding balance. Settle up before leaving' }))
      .toBe('You still have an outstanding balance. Pay what is owed outside the app and have the person receiving it confirm it in FlatMate before leaving.')
    expect(friendlyApiError({ code: 'P0001', message: 'This member has an outstanding balance and must settle up first' })).toMatch(/^This member has an outstanding balance\. Pay what is owed/)
    expect(friendlyApiError({ code: 'P0001', message: 'You still have an outstanding balance in "Flat 1". Settle up before deleting your account' })).toMatch(/in "Flat 1"\. Pay what is owed.*before deleting your account\.$/)
    expect(friendlyApiError({ code: 'P0001', message: 'Amount is more than the outstanding balance' })).toBe('Amount is more than the outstanding balance')
  })
})
