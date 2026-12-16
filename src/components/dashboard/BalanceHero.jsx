import { ArrowDownLeft, ArrowUpRight, CheckCircle2, Scale } from 'lucide-react'
import { Link } from 'react-router-dom'
import { formatINR } from '../../utils/money'

/**
 * The one number people open the app for: where they stand overall. Display only.
 * Figures come from the server-computed dashboard (flat_dashboard); nothing is recalculated here.
 */
export default function BalanceHero({ owePaise, owedPaise }) {
  const net = owedPaise - owePaise
  const status = net > 0 ? 'You are owed overall' : net < 0 ? 'You owe overall' : 'All settled up'
  return (
    <section aria-labelledby="hero-title" className="relative overflow-hidden rounded-[var(--radius-card)] bg-gradient-to-br from-brand-600 via-brand-700 to-brand-900 p-5 text-white shadow-[0_12px_32px_-12px_rgb(29_78_216/0.6)] sm:p-6" data-testid="balance-hero">
      {/* soft decorative circles */}
      <span aria-hidden className="pointer-events-none absolute -right-10 -top-16 size-48 rounded-full bg-white/10" />
      <span aria-hidden className="pointer-events-none absolute -bottom-20 right-16 size-40 rounded-full bg-white/5" />

      <div className="relative flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="hero-title" className="flex items-center gap-1.5 text-sm font-medium text-brand-100"><Scale className="size-4" aria-hidden />Your net balance</h2>
          <p className="mt-1 text-4xl font-bold tracking-tight tabular-nums sm:text-[2.75rem]" data-testid="hero-net">
            {net > 0 ? '+' : net < 0 ? '−' : ''}{formatINR(Math.abs(net))}
          </p>
          <p className="mt-1.5 inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1 text-xs font-semibold">
            {net === 0 && <CheckCircle2 className="size-3.5" aria-hidden />}{status}
          </p>
        </div>
        <Link to="/balances" className="relative shrink-0 rounded-xl bg-white/15 px-3 py-2 text-sm font-semibold text-white transition-colors hover:bg-white/25 focus-visible:outline-white">
          Details
        </Link>
      </div>

      <div className="relative mt-5 grid grid-cols-2 gap-3">
        <div className="rounded-2xl bg-white/10 p-3 ring-1 ring-inset ring-white/15 sm:p-4">
          <p className="flex items-center gap-1.5 text-xs font-medium text-brand-100">
            <span className="flex size-5 items-center justify-center rounded-full bg-rose-400/30 text-rose-100"><ArrowUpRight className="size-3.5" aria-hidden /></span>You owe
          </p>
          <p className="mt-1 text-lg font-semibold tabular-nums sm:text-xl" data-testid="hero-owe">{formatINR(owePaise)}</p>
        </div>
        <div className="rounded-2xl bg-white/10 p-3 ring-1 ring-inset ring-white/15 sm:p-4">
          <p className="flex items-center gap-1.5 text-xs font-medium text-brand-100">
            <span className="flex size-5 items-center justify-center rounded-full bg-emerald-400/30 text-emerald-100"><ArrowDownLeft className="size-3.5" aria-hidden /></span>You are owed
          </p>
          <p className="mt-1 text-lg font-semibold tabular-nums sm:text-xl" data-testid="hero-owed">{formatINR(owedPaise)}</p>
        </div>
      </div>
    </section>
  )
}
