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
/**
 * "Continue with Google". Leaves the app for Google's sign-in page; Google sends the person back to
 * /auth/callback with a one-time ?code= that supabase-js exchanges for a session (PKCE, as for email links).
 * A new Google user gets a profile automatically (handle_new_user reads the name Google provides).
 */
export async function signInWithGoogle() {
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    // select_account: on a shared phone, always let the person pick which Google account to use.
    options: { redirectTo: callbackUrl(), queryParams: { prompt: 'select_account' } },
  })
  if (error) throw error
}

/**
 * Which sign-in methods the Supabase project has switched on (public endpoint, anon key only).
 * Lets the Google button appear by itself once Google is enabled in the dashboard, and stay hidden before.
 */
export async function getAuthProviders() {
  const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/auth/v1/settings`, {
    headers: { apikey: import.meta.env.VITE_SUPABASE_ANON_KEY },
  })
  if (!response.ok) throw new Error(`Auth settings: ${response.status}`)
  const settings = await response.json()
  return { google: settings?.external?.google === true }
}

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
