import { Link, useNavigate } from 'react-router-dom'
import { ArrowDownLeft, ArrowUpRight, CloudOff, Plus, Receipt, Scale, UserRound, Wallet } from 'lucide-react'
import Button from '../../components/common/Button'
import Card, { CardBody, CardHeader } from '../../components/common/Card'
import EmptyState from '../../components/common/EmptyState'
import PageHeader from '../../components/common/PageHeader'
import Spinner from '../../components/common/Spinner'
import CategoryBars from '../../components/dashboard/CategoryBars'
import MonthlyChart from '../../components/dashboard/MonthlyChart'
import StatCard from '../../components/dashboard/StatCard'
import ExpenseCard from '../../components/expenses/ExpenseCard'
import { useAuth } from '../../hooks/useAuth'
import { useDashboard, useRecentExpenses } from '../../hooks/useExpenses'
import { useFlat } from '../../hooks/useFlat'
import { usePeople } from '../../hooks/useFlats'
import { friendlyApiError } from '../../utils/apiErrors'
import { todayISO } from '../../utils/expenseForm'
import { formatINR } from '../../utils/money'

export default function DashboardPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const { activeFlat, activeFlatId } = useFlat()
  const today = todayISO()
  const dash = useDashboard(activeFlatId, today)
  const recent = useRecentExpenses(activeFlatId, 5)
  const people = usePeople(activeFlatId).data ?? {}
  const d = dash.data
  const net = d ? d.owedPaise - d.owePaise : 0

  return (
    <>
      <PageHeader title="Dashboard" description={activeFlat ? `${activeFlat.name} — spending and balances at a glance.` : undefined}
        action={<Link to="/expenses/new"><Button icon={Plus}>Quick add</Button></Link>} />

      {dash.isLoading && <Spinner label="Loading dashboard" />}
      {dash.isError && (
        <Card><EmptyState icon={CloudOff} title="Couldn’t load the dashboard" description={friendlyApiError(dash.error)} action={<Button onClick={() => dash.refetch()}>Retry</Button>} /></Card>
      )}
      {d && (
        <div className="grid grid-cols-1 gap-6">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <StatCard icon={Wallet} label="Total flat expenses" value={formatINR(d.totalPaise)} hint={`${d.expenseCount} expense${d.expenseCount === 1 ? '' : 's'}, everyone’s combined`} />
            <StatCard icon={UserRound} label="My total expenses" value={formatINR(d.myShareTotalPaise)} hint="Only your share of them" />
            <StatCard icon={ArrowUpRight} label="You owe" value={formatINR(d.owePaise)} tone={d.owePaise > 0 ? 'bad' : 'neutral'} hint="To flatmates, after netting" />
            <StatCard icon={ArrowDownLeft} label="You are owed" value={formatINR(d.owedPaise)} tone={d.owedPaise > 0 ? 'good' : 'neutral'} hint="From flatmates, after netting" />
            <StatCard icon={Scale} label="My net balance" value={`${net > 0 ? '+' : net < 0 ? '−' : ''}${formatINR(Math.abs(net))}`} tone={net > 0 ? 'good' : net < 0 ? 'bad' : 'neutral'}
              hint={net > 0 ? 'You are owed overall' : net < 0 ? 'You owe overall' : 'All settled'} />
          </div>

          <Card>
            <CardHeader title="Monthly spending" description={`This month: flat ${formatINR(d.monthTotalPaise)} · your share ${formatINR(d.monthMyShareTotalPaise)}`} />
            <CardBody><MonthlyChart months={d.months} /></CardBody>
          </Card>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader title="By category" description="All flat spending" />
              <CardBody><CategoryBars categories={d.categories} /></CardBody>
            </Card>
            <Card className="overflow-hidden">
              <CardHeader title="Recent expenses" action={<Link to="/activity" className="text-sm font-medium text-brand-700 hover:underline">View all</Link>} />
              {recent.data?.length ? (
                <ul className="divide-y divide-slate-100">
                  {recent.data.map((e) => <li key={e.id}><ExpenseCard expense={e} people={people} meId={user.id} onClick={() => navigate('/activity', { state: { open: e.id } })} /></li>)}
                </ul>
              ) : (
                <EmptyState icon={Receipt} title="No expenses yet" description="Add your first shared expense." action={<Link to="/expenses/new"><Button icon={Plus}>Add expense</Button></Link>} />
              )}
            </Card>
          </div>
        </div>
      )}
    </>
  )
}
