import { Link } from 'react-router-dom'
import { Lock, Paperclip, Pencil, Trash2 } from 'lucide-react'
import Alert from '../common/Alert'
import Badge from '../common/Badge'
import Button from '../common/Button'
import Modal from '../common/Modal'
import { useReceiptUrl } from '../../hooks/useReport'
import { categoryLabel } from '../../utils/categories'
import { formatDay } from '../../utils/format'
import { formatINR } from '../../utils/money'
import { personName } from '../../utils/people'
import { SPLIT_TYPES, basisPointsToPercentString } from '../../utils/split'

const SPLIT_LABEL = { equal: 'Split equally', custom: 'Exact amounts', percentage: 'By percentage', shares: 'By shares' }

function splitDetail(expense, share) {
  if (share.splitValue == null) return null
  if (expense.splitType === SPLIT_TYPES.PERCENTAGE) return `${basisPointsToPercentString(share.splitValue)}%`
  if (expense.splitType === SPLIT_TYPES.SHARES) return `${share.splitValue} ${share.splitValue === 1 ? 'share' : 'shares'}`
  return null
}

function Receipt({ path }) {
  const url = useReceiptUrl(path)
  return (
    <div>
      <p className="mb-1 flex items-center gap-1.5 text-sm font-medium text-slate-700"><Paperclip className="size-4" aria-hidden />Receipt</p>
      {url.data ? (
        <a href={url.data} target="_blank" rel="noreferrer noopener" title="Open full size">
          <img src={url.data} alt="Receipt" className="max-h-56 rounded-xl border border-slate-200 object-contain" />
        </a>
      ) : <p className="text-sm text-slate-500">{url.isError ? 'Couldn’t load the receipt.' : 'Loading receipt…'}</p>}
    </div>
  )
}

/** Full breakdown of one expense, including who is NOT part of it. */
export default function ExpenseDetailModal({ expense, people, meId, activeMembers, canChange, locked, onClose, onDelete, editPath }) {
  if (!expense) return <Modal open={false} onClose={onClose} title="" />
  const participantIds = new Set(expense.shares.map((s) => s.userId))
  const notInvolved = activeMembers.filter((m) => !participantIds.has(m.userId))

  return (
    <Modal
      open
      onClose={onClose}
      title={expense.title}
      description={`${categoryLabel(expense.category)} · ${formatDay(expense.expenseDate)}`}
      footer={
        <>
          {/* When it can be changed, Edit is the main action (on phones it sits on top); otherwise Close is. */}
          {canChange && !locked && <Button variant="ghost" icon={Trash2} className="text-red-600 hover:bg-red-50" onClick={onDelete}>Delete</Button>}
          <Button variant={canChange && !locked ? 'secondary' : 'primary'} onClick={onClose}>Close</Button>
          {canChange && !locked && <Link to={editPath}><Button icon={Pencil} className="w-full">Edit</Button></Link>}
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex items-end justify-between rounded-xl bg-slate-50 p-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Total</p>
            <p className="text-2xl font-semibold tabular-nums text-slate-900">{formatINR(expense.amountPaise)}</p>
          </div>
          <Badge tone="brand">{SPLIT_LABEL[expense.splitType]}</Badge>
        </div>

        <dl className="grid grid-cols-2 gap-3 text-sm">
          <div><dt className="text-slate-500">Paid by</dt><dd className="font-medium text-slate-900">{personName(people, expense.paidBy, meId)}</dd></div>
          <div><dt className="text-slate-500">Added by</dt><dd className="font-medium text-slate-900">{personName(people, expense.createdBy, meId)}</dd></div>
        </dl>

        <div>
          <p className="mb-2 text-sm font-medium text-slate-700">Shared by {expense.shares.length} {expense.shares.length === 1 ? 'person' : 'people'}</p>
          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
            {expense.shares.map((share) => (
              <li key={share.userId} className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm">
                <span className="min-w-0 truncate font-medium text-slate-800">
                  {personName(people, share.userId, meId)}
                  {splitDetail(expense, share) && <span className="ml-2 font-normal text-slate-500">{splitDetail(expense, share)}</span>}
                </span>
                <span className="font-semibold tabular-nums text-slate-900">{formatINR(share.sharePaise)}</span>
              </li>
            ))}
          </ul>
          {notInvolved.length > 0 && (
            <p className="mt-2 text-xs text-slate-500">Not part of this expense (owe nothing): {notInvolved.map((m) => personName(people, m.userId, meId)).join(', ')}</p>
          )}
        </div>

        {expense.receiptPath && <Receipt path={expense.receiptPath} />}

        {expense.notes && (
          <div>
            <p className="text-sm font-medium text-slate-700">Notes</p>
            <p className="mt-1 whitespace-pre-wrap text-sm text-slate-600">{expense.notes}</p>
          </div>
        )}

        {locked && (
          <Alert variant="info"><span className="flex items-center gap-2"><Lock className="size-4 shrink-0" aria-hidden /> {typeof locked === 'string' ? locked : 'Someone in this expense has left the flat, so it is kept as a read-only record.'}</span></Alert>
        )}
      </div>
    </Modal>
  )
}
