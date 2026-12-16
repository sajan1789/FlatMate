import { cn } from '../../utils/cn'

/** A grey placeholder shaped like the content that is loading. Animation is switched off for reduced-motion users (see index.css). */
export default function Skeleton({ className }) {
  return <div aria-hidden className={cn('animate-pulse rounded-lg bg-slate-200/80', className)} />
}

export function CardSkeleton({ rows = 3 }) {
  return (
    <div className="rounded-[var(--radius-card)] border border-slate-200/70 bg-white p-5 shadow-card" aria-hidden>
      <Skeleton className="h-4 w-1/3" />
      <div className="mt-5 space-y-4">
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="flex items-center gap-3">
            <Skeleton className="size-9 shrink-0 rounded-full" />
            <div className="flex-1 space-y-2"><Skeleton className="h-3.5 w-2/5" /><Skeleton className="h-3 w-3/5" /></div>
            <Skeleton className="h-4 w-16" />
          </div>
        ))}
      </div>
    </div>
  )
}

/** Placeholder for the Dashboard / Balances while their numbers load. */
export function StatsSkeleton({ count = 5 }) {
  return (
    <div role="status" aria-label="Loading" className="grid grid-cols-1 gap-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5" aria-hidden>
        {Array.from({ length: count }, (_, i) => (
          <div key={i} className={`rounded-[var(--radius-card)] border border-slate-200/70 bg-white p-4 shadow-card sm:p-5 ${i === count - 1 ? 'col-span-2 lg:col-span-1' : ''}`}>
            <Skeleton className="h-3.5 w-1/2" /><Skeleton className="mt-3 h-7 w-2/3" /><Skeleton className="mt-2 h-3 w-3/4" />
          </div>
        ))}
      </div>
      <CardSkeleton />
    </div>
  )
}

/** Placeholder shaped like the Dashboard: balance card, two stats, balances. */
export function DashboardSkeleton() {
  return (
    <div role="status" aria-label="Loading dashboard" className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-3">
      <div className="h-48 animate-pulse rounded-[var(--radius-card)] bg-brand-100/70 lg:col-span-2" aria-hidden />
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-1" aria-hidden>
        {[0, 1].map((i) => (
          <div key={i} className="rounded-[var(--radius-card)] border border-slate-200/70 bg-white p-4 shadow-card sm:p-5">
            <Skeleton className="h-3.5 w-1/2" /><Skeleton className="mt-3 h-7 w-2/3" /><Skeleton className="mt-2 h-3 w-3/4" />
          </div>
        ))}
      </div>
      <div className="lg:col-span-3"><CardSkeleton rows={2} /></div>
    </div>
  )
}
