import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, CalendarDays, CloudOff, Plus, Receipt } from 'lucide-react'
import MyBalancesSummary from '../../components/balances/MyBalancesSummary'
import Button from '../../components/common/Button'
import Card, { CardBody } from '../../components/common/Card'
import EmptyState from '../../components/common/EmptyState'
import { DashboardSkeleton } from '../../components/common/Skeleton'
import BalanceHero from '../../components/dashboard/BalanceHero'
import CategoryBars from '../../components/dashboard/CategoryBars'
import CycleCard from '../../components/dashboard/CycleCard'
import ExpenseCard from '../../components/expenses/ExpenseCard'
import { useAuth } from '../../hooks/useAuth'
import { useDashboard, useRecentExpenses } from '../../hooks/useExpenses'
import { useFlat } from '../../hooks/useFlat'
import { usePeople } from '../../hooks/useFlats'
import { useProfile } from '../../hooks/useProfile'
import { useReport } from '../../hooks/useReport'
import { friendlyApiError } from '../../utils/apiErrors'
import { cycleFor } from '../../utils/cycle'
import { todayISO } from '../../utils/expenseForm'

const greeting = (hour) => (hour < 5 ? 'Good evening' : hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening')

/** Section card with a title row and an optional "see all" link. */
function Section({ title, description, to, linkText = 'View all', children, className = '' }) {
  return (
    <Card className={`overflow-hidden ${className}`}>
      <div className="flex items-start justify-between gap-3 px-4 pb-2 pt-4 sm:px-5">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-slate-900">{title}</h2>
          {description && <p className="mt-0.5 text-sm text-slate-500">{description}</p>}
        </div>
        {to && <Link to={to} className="-mr-2 inline-flex h-9 shrink-0 items-center gap-1 rounded-lg px-2 text-sm font-medium text-brand-700 hover:bg-brand-50">{linkText} <ArrowRight className="size-4" aria-hidden /></Link>}
      </div>
      {children}
    </Card>
  )
}

export default function DashboardPage() {
  const { user } = useAuth()
  const { data: profile } = useProfile()
  const navigate = useNavigate()
  const { activeFlat, activeFlatId } = useFlat()
  const today = todayISO()
  const dash = useDashboard(activeFlatId, today)
  const recent = useRecentExpenses(activeFlatId, 5)
  const people = usePeople(activeFlatId).data ?? {}
  const d = dash.data
  const cycle = cycleFor(today)
  const cycleReport = useReport({ flatId: activeFlatId, from: cycle.start, to: cycle.end })
  const firstName = String(profile?.full_name ?? user?.user_metadata?.full_name ?? '').trim().split(/\s+/)[0]
  const [now] = useState(() => new Date()) // fixed for this visit, so the greeting doesn't flicker on re-render
  const dateLabel = new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long' }).format(now)

  return (
    <>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3 sm:mb-6">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-sm text-slate-500"><CalendarDays className="size-4" aria-hidden />{dateLabel}</p>
          <h1 className="mt-0.5 text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">
            {greeting(now.getHours())}{firstName ? `, ${firstName}` : ''}
          </h1>
          {activeFlat && <p className="sr-only">Dashboard for {activeFlat.name}</p>}
        </div>
      </div>

      {dash.isLoading && <DashboardSkeleton />}
      {dash.isError && (
        <Card><EmptyState icon={CloudOff} title="Couldn’t load the dashboard" description={friendlyApiError(dash.error)} action={<Button onClick={() => dash.refetch()}>Retry</Button>} /></Card>
      )}
      {d && (
        <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-3">
          <div className="animate-rise lg:col-span-2">
            <BalanceHero owePaise={d.owePaise} owedPaise={d.owedPaise} />
          </div>
          <div className="animate-rise [animation-delay:60ms]">
            <CycleCard cycle={cycle} today={today} report={cycleReport} />
          </div>

          <div className="animate-rise [animation-delay:120ms] lg:col-span-3">
            <MyBalancesSummary flatId={activeFlatId} />
          </div>

          <div className="animate-rise [animation-delay:180ms] lg:col-span-2">
            <Section title="Recent expenses" description="The latest spending in your flat" to="/activity">
              {recent.data?.length ? (
                <ul className="divide-y divide-slate-100 border-t border-slate-100">
                  {recent.data.map((e) => <li key={e.id}><ExpenseCard expense={e} people={people} meId={user.id} onClick={() => navigate('/activity', { state: { open: e.id } })} /></li>)}
                </ul>
              ) : recent.isLoading ? null : (
                <EmptyState icon={Receipt} title="No expenses yet" description="Add the first shared bill (rent, groceries, Wi-Fi) and FlatMate works out who owes what."
                  action={<Link to="/expenses/new"><Button icon={Plus}>Add expense</Button></Link>} />
              )}
            </Section>
          </div>
          <div className="animate-rise [animation-delay:240ms]">
            <Section title="By category" description="Where this cycle’s money went" to="/reports" linkText="Reports">
              <CardBody className="pt-3"><CategoryBars categories={cycleReport.data?.categories ?? []} limit={5} /></CardBody>
            </Section>
          </div>
        </div>
      )}
    </>
  )
}
