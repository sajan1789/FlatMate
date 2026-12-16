import { useState } from 'react'
import { ArrowDownLeft, ArrowRight, ArrowUpRight, CheckCircle2, CloudOff, History, PartyPopper } from 'lucide-react'
import { Link } from 'react-router-dom'
import Alert from '../common/Alert'
import Avatar from '../common/Avatar'
import Button from '../common/Button'
import Card from '../common/Card'
import CopyButton from '../common/CopyButton'
import EmptyState from '../common/EmptyState'
import { CardSkeleton } from '../common/Skeleton'
import ConfirmPaymentModal from './ConfirmPaymentModal'
import { useAuth } from '../../hooks/useAuth'
import { usePeople } from '../../hooks/useFlats'
import { usePairBalances, usePairBalancesAt, useSettlementsInRange } from '../../hooks/useSettlements'
import { cn } from '../../utils/cn'
import { friendlyApiError } from '../../utils/apiErrors'
import { cycleFor, openingDate } from '../../utils/cycle'
import { todayISO } from '../../utils/expenseForm'
import { formatDay } from '../../utils/format'
import { formatINR } from '../../utils/money'
import { explainPair, mineTotals, partitionPairs, signedWith } from '../../utils/settlement'

const TONES = {
  bad: { panel: 'bg-rose-50/60 ring-rose-100', bar: 'bg-rose-500', icon: 'bg-rose-100 text-rose-700', text: 'text-rose-700', chip: 'bg-rose-100 text-rose-800' },
  good: { panel: 'bg-emerald-50/60 ring-emerald-100', bar: 'bg-emerald-500', icon: 'bg-emerald-100 text-emerald-700', text: 'text-emerald-700', chip: 'bg-emerald-100 text-emerald-800' },
}

const signed = (paise) => `${paise > 0 ? '+' : paise < 0 ? '−' : ''}${formatINR(Math.abs(paise))}`

/** "How is this worked out?": carried in + this cycle's shared expenses + payments = now. Display only, from server figures. */
function Breakdown({ pair, parts, cycle, firstName }) {
  if (!parts) return null
  const row = (label, value, strong = false) => (
    <div className={cn('flex items-baseline justify-between gap-3 py-1', strong && 'border-t border-slate-200 pt-1.5 font-semibold text-slate-900')}>
      <dt>{label}</dt><dd className="tabular-nums">{strong ? formatINR(value) : signed(value)}</dd>
    </div>
  )
  // Shown from this row's point of view: positive = adds to what this row says is owed.
  return (
    <details className="group mt-2 rounded-lg bg-slate-50 px-3 py-1.5 text-xs text-slate-600" data-testid="breakdown">
      <summary className="flex min-h-8 cursor-pointer list-none items-center justify-between font-medium text-brand-700">
        How is this worked out?<span className="text-slate-500 group-open:rotate-180" aria-hidden>▾</span>
      </summary>
      <dl className="mt-1">
        {row(`Carried from before ${formatDay(cycle.start)}`, parts.opening)}
        {row(`Shared expenses since ${formatDay(cycle.start)}`, parts.expenses)}
        {row(pair.iOwe ? `Payments you made to ${firstName}` : `Payments ${firstName} made to you`, parts.payments)}
        {row(pair.iOwe ? `You owe ${firstName} now` : `${firstName} owes you now`, pair.amountPaise, true)}
      </dl>
    </details>
  )
}

function Group({ title, caption, icon: Icon, tone, total, pairs, people, emptyText, renderExtra }) {
  const t = TONES[tone]
  return (
    <div data-testid={tone === 'bad' ? 'owe-group' : 'owed-group'} className={cn('overflow-hidden rounded-2xl ring-1 ring-inset', t.panel)}>
      <div className="flex items-center justify-between gap-3 px-4 py-3">
        <h3 className="flex items-center gap-2.5">
          <span className={cn('flex size-8 items-center justify-center rounded-xl', t.icon)}><Icon className="size-4" aria-hidden /></span>
          <span>
            <span className={cn('block text-sm font-semibold', t.text)}>{title}</span>
            <span className="block text-xs font-normal text-slate-500">{caption}</span>
          </span>
        </h3>
        <span className={cn('text-base font-bold tabular-nums', t.text)}>{formatINR(total)}</span>
      </div>
      {pairs.length === 0 ? (
        <p className="flex items-center gap-2 border-t border-white px-4 py-3 text-sm text-slate-500"><CheckCircle2 className="size-4 text-slate-400" aria-hidden />{emptyText}</p>
      ) : (
        <ul className="space-y-1.5 px-2 pb-2">
          {pairs.map((pair) => {
            const person = people[pair.other]
            const name = person?.name ?? 'Former member'
            const share = total > 0 ? Math.round((pair.amountPaise / total) * 100) : 0
            return (
              <li key={pair.other} className="rounded-xl bg-white px-3 py-2.5 shadow-[0_1px_2px_rgb(15_23_42/0.05)]" data-testid="dash-pair">
                <div className="flex items-center gap-3">
                  <Avatar name={name} src={person?.avatarUrl} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-slate-900">
                      {name}{person?.status === 'left' && <span className="ml-1.5 text-xs font-normal text-slate-500">(left the flat)</span>}
                    </p>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100" aria-hidden>
                      <div className={cn('h-full rounded-full', t.bar)} style={{ width: `${Math.max(4, share)}%` }} />
                    </div>
                  </div>
                  <span className={cn('shrink-0 rounded-lg px-2 py-1 text-sm font-bold tabular-nums', t.chip)}>
                    <span className="sr-only">{tone === 'bad' ? `You need to pay ${name} ` : `${name} needs to pay you `}</span>{formatINR(pair.amountPaise)}
                  </span>
                </div>
                {renderExtra(pair, person, name)}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

/**
 * Who you need to pay and who needs to pay you, for the Dashboard and the Balances page. Everything comes from the
 * same pair balances (usePairBalances + partitionPairs + mineTotals), so the two pages can never disagree.
 * Unpaid amounts are simply still there in a new cycle (the ledger never resets), and each row says what was
 * already outstanding when the cycle began. There are no payments in the app: the person who RECEIVED money
 * confirms it with "Received?".
 */
export default function MyBalancesSummary({ flatId, variant = 'dashboard' }) {
  const { user } = useAuth()
  const today = todayISO()
  const cycle = cycleFor(today)
  const pairs = usePairBalances(flatId)
  const opening = usePairBalancesAt(flatId, openingDate(cycle))
  const payments = useSettlementsInRange(variant === 'balances' ? flatId : null, cycle.start, cycle.end)
  const people = usePeople(flatId).data ?? {}
  const [confirming, setConfirming] = useState(null)
  const [done, setDone] = useState(null)
  const { mine } = partitionPairs(pairs.data ?? [], user.id)
  const { owe, owed } = mineTotals(mine)
  const firstName = (name) => String(name ?? '').trim().split(/\s+/)[0] || name

  const extra = (pair, person, name) => {
    // carried: what was already owed, in this same direction, the day before this cycle began (opening balance)
    const carried = opening.data ? signedWith(opening.data, user.id, pair.other) * (pair.iOwe ? -1 : 1) : 0
    const parts = variant === 'balances' && opening.data && payments.data
      ? explainPair({ pair, meId: user.id, opening: opening.data, payments: payments.data }) : null
    return (
      <>
        {carried > 0 && (
          <p className="mt-2 flex items-center gap-1.5 text-xs text-slate-600" data-testid="carried">
            <History className="size-3.5 shrink-0 text-amber-600" aria-hidden />
            <span><strong className="font-semibold tabular-nums text-slate-800">{formatINR(Math.min(carried, pair.amountPaise))}</strong> carried from before {formatDay(cycle.start)}</span>
          </p>
        )}
        {pair.iOwe ? (
          <>
            {person?.upiId && (
              <div className="mt-2 flex items-center justify-between gap-2 rounded-lg bg-slate-50 py-1 pl-3 pr-1 text-xs text-slate-600">
                <span className="min-w-0 truncate">Pay by UPI: <span className="font-medium text-slate-800">{person.upiId}</span></span>
                <CopyButton text={person.upiId} label="Copy UPI ID" />
              </div>
            )}
            {person?.status === 'active' && (
              <p className="mt-2 text-xs text-slate-500">After you pay, {firstName(name)} confirms it and this amount goes down.</p>
            )}
          </>
        ) : person?.status === 'active' ? (
          <div className="mt-2 flex items-center justify-between gap-2">
            <p className="text-xs text-slate-500">Got the money? Confirm it so the balance updates.</p>
            <Button size="sm" variant="secondary" className="shrink-0" onClick={() => { setDone(null); setConfirming({ pair, name }) }}>Received?</Button>
          </div>
        ) : null}
        {variant === 'balances' && <Breakdown pair={pair} parts={parts} cycle={cycle} firstName={firstName(name)} />}
      </>
    )
  }

  return (
    <Card className="overflow-hidden" aria-labelledby="my-balances-title">
      <div className="flex items-start justify-between gap-3 px-4 pb-1 pt-4 sm:px-5">
        <div className="min-w-0">
          <h2 id="my-balances-title" className="text-base font-semibold text-slate-900">{variant === 'dashboard' ? 'My outstanding balances' : 'Your balances'}</h2>
          <p className="mt-0.5 text-sm text-slate-500">Includes anything still unpaid from earlier cycles. Pay outside the app (UPI, cash or bank).</p>
        </div>
        {variant === 'dashboard' && (
          <Link to="/balances" className="-mr-2 inline-flex h-9 shrink-0 items-center gap-1 rounded-lg px-2 text-sm font-medium text-brand-700 hover:bg-brand-50">
            Details <ArrowRight className="size-4" aria-hidden />
          </Link>
        )}
      </div>
      <div className="p-3 sm:p-4">
        {done && <Alert variant="success" className="mb-3">{done}</Alert>}
        {pairs.isLoading && <div role="status" aria-label="Loading balances"><CardSkeleton rows={2} /></div>}
        {pairs.isError && (
          <EmptyState icon={CloudOff} title="Couldn’t load balances" description={friendlyApiError(pairs.error)} action={<Button onClick={() => pairs.refetch()}>Retry</Button>} />
        )}
        {pairs.isSuccess && mine.length === 0 && (
          <EmptyState icon={PartyPopper} tone="good" title="You’re all settled up" description="Nobody owes you anything and you don’t owe anyone. New shared expenses will show up here." />
        )}
        {pairs.isSuccess && mine.length > 0 && (
          <div className="grid gap-3 lg:grid-cols-2">
            <Group title="You owe" caption="Money you need to pay" icon={ArrowUpRight} tone="bad" total={owe} pairs={mine.filter((p) => p.iOwe)} people={people} emptyText="You don’t owe anyone" renderExtra={extra} />
            <Group title="You are owed" caption="Money you’ll receive" icon={ArrowDownLeft} tone="good" total={owed} pairs={mine.filter((p) => !p.iOwe)} people={people} emptyText="Nobody owes you right now" renderExtra={extra} />
          </div>
        )}
      </div>
      {confirming && (
        <ConfirmPaymentModal key={confirming.pair.other} flatId={flatId} payer={confirming.pair.other} payerName={confirming.name}
          outstandingPaise={confirming.pair.amountPaise}
          onClose={() => setConfirming(null)} onDone={(message) => { setConfirming(null); setDone(message) }} />
      )}
    </Card>
  )
}
