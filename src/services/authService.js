import { supabase } from '../lib/supabaseClient'

/** All auth calls live here. Passwords go straight to Supabase Auth; the app never stores them. */

const callbackUrl = () => `${window.location.origin}/auth/callback`
const normalizeEmail = (email) => email.trim().toLowerCase()

export async function signUp({ fullName, email, password, captchaToken }) {
  const { data, error } = await supabase.auth.signUp({
    email: normalizeEmail(email),
    password,
    options: { data: { full_name: fullName.trim() }, emailRedirectTo: callbackUrl(), captchaToken },
  })
  if (error) throw error
  return {
    session: data.session,
    // No session means the project requires email verification first.
    needsEmailConfirmation: !data.session,
    // With confirmation on, Supabase hides "already registered" by returning a user with no identities.
    possiblyExistingAccount: data.user?.identities?.length === 0,
  }
}

export async function signIn({ email, password, captchaToken }) {
  const { data, error } = await supabase.auth.signInWithPassword({ email: normalizeEmail(email), password, options: { captchaToken } })
  if (error) throw error
  return data.session
}

/** Signs out this device only. Pass { everywhere: true } to revoke every session. */
export async function signOut({ everywhere = false } = {}) {
  const { error } = await supabase.auth.signOut({ scope: everywhere ? 'global' : 'local' })
  if (error) throw error
}

export async function requestPasswordReset({ email, captchaToken }) {
  const { error } = await supabase.auth.resetPasswordForEmail(normalizeEmail(email), {
    redirectTo: `${window.location.origin}/reset-password`,
    captchaToken,
  })
  if (error) throw error
}

export async function updatePassword(password) {
  const { error } = await supabase.auth.updateUser({ password })
  if (error) throw error
}

export async function resendConfirmation({ email, captchaToken }) {
  const { error } = await supabase.auth.resend({
    type: 'signup',
    email: normalizeEmail(email),
    options: { emailRedirectTo: callbackUrl(), captchaToken },
  })
  if (error) throw error
}
