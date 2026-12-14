import { CheckCircle2, CircleAlert } from 'lucide-react'
import { isSupabaseConfigured } from '../../lib/supabaseClient'
import Card, { CardBody, CardHeader } from './Card'

/** Developer aid: shows whether the Supabase environment variables are in place. */
export default function SetupStatus() {
  return (
    <Card>
      <CardHeader title="Project setup" description="Environment check for this build" />
      <CardBody>
        {isSupabaseConfigured ? (
          <p className="flex items-center gap-2 text-sm text-emerald-700">
            <CheckCircle2 className="size-5 shrink-0" aria-hidden /> Supabase environment variables found.
          </p>
        ) : (
          <div className="flex gap-3 rounded-xl bg-amber-50 p-4 text-sm text-amber-900 ring-1 ring-inset ring-amber-200">
            <CircleAlert className="size-5 shrink-0" aria-hidden />
            <div>
              <p className="font-medium">Supabase is not configured yet.</p>
              <p className="mt-1 text-amber-800">
                Copy <code className="rounded bg-amber-100 px-1">.env.example</code> to{' '}
                <code className="rounded bg-amber-100 px-1">.env.local</code> and add your project URL and anon key.
                See <code className="rounded bg-amber-100 px-1">supabase/README.md</code> for the full walkthrough.
              </p>
            </div>
          </div>
        )}
      </CardBody>
    </Card>
  )
}
