import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

/** True only when real values were supplied in .env.local (not the .env.example placeholders). */
export const isSupabaseConfigured = Boolean(
  url && anonKey && /^https?:\/\//.test(url) && !url.includes('your-project-ref') && !anonKey.startsWith('your-'),
)

if (!isSupabaseConfigured) {
  console.warn('[FlatMate] Supabase is not configured. Copy .env.example to .env.local and add your project URL and anon key.')
}

/**
 * Browser client. Uses ONLY the public anon key; all access control is enforced
 * by Row Level Security and the functions in supabase/migrations.
 * Falls back to an inert placeholder so the app can still render a setup screen.
 */
export const supabase = createClient(
  isSupabaseConfigured ? url : 'http://localhost:54321',
  isSupabaseConfigured ? anonKey : 'placeholder-anon-key',
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      // PKCE: email links carry a one-time ?code= that is exchanged for a session,
      // instead of putting access tokens in the URL.
      flowType: 'pkce',
    },
  },
)
