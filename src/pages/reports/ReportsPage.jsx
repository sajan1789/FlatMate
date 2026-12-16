import { useState } from 'react'
import { Link } from 'react-router-dom'
import { CloudOff, Download, Hash, Receipt, UserRound, Wallet } from 'lucide-react'
import Alert from '../../components/common/Alert'
import Button from '../../components/common/Button'
import Card, { CardBody, CardHeader } from '../../components/common/Card'
import EmptyState from '../../components/common/EmptyState'
import PageHeader from '../../components/common/PageHeader'
import Spinner from '../../components/common/Spinner'
import CategoryBars from '../../components/dashboard/CategoryBars'
import MonthlyChart from '../../components/dashboard/MonthlyChart'
import StatCard from '../../components/dashboard/StatCard'
import PeopleTable from '../../components/reports/PeopleTable'
import ReportFilters from '../../components/reports/ReportFilters'
import { useAuth } from '../../hooks/useAuth'
import { useFlat } from '../../hooks/useFlat'
import { useMembers, usePeople } from '../../hooks/useFlats'
import { useReport } from '../../hooks/useReport'
import { listAllExpenses, EXPORT_LIMIT } from '../../services/expenseService'
import { friendlyApiError } from '../../utils/apiErrors'
import { categoryLabel } from '../../utils/categories'
import { expensesToCsv } from '../../utils/csv'
import { todayISO } from '../../utils/expenseForm'
import { formatDay } from '../../utils/format'
import { formatINR } from '../../utils/money'
import { personName } from '../../utils/people'
import { presetRange, validateRange } from '../../utils/reportRange'
import { cycleFor, previousCycle } from '../../utils/cycle'

function downloadCsv(filename, csv) {
  // BOM so Excel reads rupee-less UTF-8 names correctly.
  const url = URL.createObjectURL(new Blob(['﻿', csv], { type: 'text/csv;charset=utf-8' }))
  const a = Object.assign(document.createElement('a'), { href: url, download: filename })
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export default function ReportsPage() {
  const { user } = useAuth()
  const { activeFlat, activeFlatId } = useFlat()
  const today = todayISO()
  const [preset, setPreset] = useState('this-cycle')
  const [custom, setCustom] = useState(() => presetRange('this-month', today))
  const [category, setCategory] = useState('')
  const [paidBy, setPaidBy] = useState('')
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState(null)

  // Monthly cycles (8th–7th) come from utils/cycle; calendar presets from utils/reportRange.
  const thisCycle = cycleFor(today)
  const range = preset === 'custom' ? custom
    : preset === 'this-cycle' ? { from: thisCycle.start, to: thisCycle.end }
      : preset === 'last-cycle' ? (({ start, end }) => ({ from: start, to: end }))(previousCycle(thisCycle))
        : presetRange(preset, today)
  const rangeError = preset === 'custom' ? validateRange(custom) : null
  const members = useMembers(activeFlatId).data ?? []
  const directory = usePeople(activeFlatId).data ?? {}
  const report = useReport({ flatId: activeFlatId, ...range, category, paidBy, enabled: !rangeError })
  const r = report.data

  const exportCsv = async () => {
    setExporting(true)
    setExportError(null)
    try {
      const rows = await listAllExpenses({ flatId: activeFlatId, scope: 'all', category: category || undefined, paidBy: paidBy || undefined, from: range.from, to: range.to })
      const csv = expensesToCsv(rows, (id) => personName(directory, id, null))
      downloadCsv(`expenses_${range.from}_to_${range.to}.csv`, csv)
    } catch (error) {
      setExportError(friendlyApiError(error))
    } finally {
      setExporting(false)
    }
  }

  return (
    <>
      <PageHeader title="Reports" description={<>{activeFlat?.name ?? 'Your flat'}: where the money went, for any period. <Link to="/history" className="-my-2 inline-block py-2.5 font-medium text-brand-700 hover:underline">Monthly history</Link></>}
        action={<Button variant="secondary" icon={Download} onClick={exportCsv} loading={exporting} disabled={Boolean(rangeError) || !r || r.expenseCount === 0}>Export CSV</Button>} />
      <ReportFilters preset={preset} onPreset={setPreset} custom={custom} onCustom={setCustom} category={category} onCategory={setCategory}
        paidBy={paidBy} onPaidBy={setPaidBy} members={members} meId={user.id} rangeError={rangeError} />
      {exportError && <Alert variant="error" className="mb-4">{exportError}</Alert>}

      {!rangeError && report.isLoading && <Spinner label="Building report" />}
      {report.isError && (
        <Card><EmptyState icon={CloudOff} title="Couldn’t build the report" description={friendlyApiError(report.error)} action={<Button onClick={() => report.refetch()}>Retry</Button>} /></Card>
      )}
      {r && !rangeError && (
        <div className="grid grid-cols-1 gap-6">
          <p className="text-sm text-slate-500" data-testid="report-range">{formatDay(range.from)} – {formatDay(range.to)}{r.expenseCount >= EXPORT_LIMIT ? ' (exports are limited to the first 5,000 expenses)' : ''}</p>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard icon={Wallet} label="Flat spending" value={formatINR(r.totalPaise)} hint="Everyone’s combined" />
            <StatCard icon={UserRound} label="Your share" value={formatINR(r.myShareTotalPaise)} hint="Only what you owe for" />
            <StatCard icon={Hash} label="Expenses" value={String(r.expenseCount)} />
            <StatCard icon={Receipt} label="Average expense" value={formatINR(r.expenseCount ? Math.round(r.totalPaise / r.expenseCount) : 0)} />
          </div>

          <Card>
            <CardHeader title={r.granularity === 'day' ? 'Spending by day' : 'Spending by month'} />
            <CardBody>
              <MonthlyChart months={r.series.map((b) => ({ month: b.bucket, totalPaise: b.totalPaise, myShareTotalPaise: b.myShareTotalPaise }))} granularity={r.granularity} unit="period" />
            </CardBody>
          </Card>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card><CardHeader title="By category" description="Flat spending in this period" /><CardBody><CategoryBars categories={r.categories} /></CardBody></Card>
            <Card><CardHeader title="Paid vs. share, per person" description="What each person paid out compared with what they consumed" /><CardBody><PeopleTable people={r.people} directory={directory} meId={user.id} /></CardBody></Card>
          </div>

          <Card className="overflow-hidden">
            <CardHeader title="Biggest expenses" />
            {r.topExpenses.length === 0 ? <p className="p-5 text-center text-sm text-slate-500">No expenses in this period.</p> : (
              <ol className="divide-y divide-slate-100">
                {r.topExpenses.map((t) => (
                  <li key={t.id} className="flex items-center justify-between gap-3 px-5 py-3 text-sm" data-testid="top-expense">
                    <span className="min-w-0">
                      <span className="block truncate font-medium text-slate-900">{t.title}</span>
                      <span className="text-xs text-slate-500">{categoryLabel(t.category)} · {formatDay(t.expenseDate)} · paid by {personName(directory, t.paidBy, user.id)}</span>
                    </span>
                    <span className="shrink-0 font-semibold tabular-nums">{formatINR(t.amountPaise)}</span>
                  </li>
                ))}
              </ol>
            )}
          </Card>
        </div>
      )}
    </>
  )
}
