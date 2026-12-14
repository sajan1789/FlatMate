import { useRef, useState } from 'react'
import Alert from '../common/Alert'
import Button from '../common/Button'
import Modal from '../common/Modal'
import { formatINR } from '../../utils/money'
import { NOTES_MAX } from '../../utils/settlement'

/** Confirm + optional reason. Mounted fresh per open so each open has its own idempotency key. */
export default function ReverseModal({ settlement, nameOf, onClose, onConfirm, submitting, error }) {
  const [reason, setReason] = useState('')
  const key = useRef(crypto.randomUUID())
  return (
    <Modal open onClose={onClose} title="Reverse this payment?"
      description={`${nameOf(settlement.paidBy)} → ${nameOf(settlement.paidTo)} · ${formatINR(settlement.amountPaise)}`}>
      <div className="space-y-4">
        {error && <Alert variant="error">{error}</Alert>}
        <p className="text-sm text-slate-600">
          This adds an opposite entry that cancels the payment, so the {formatINR(settlement.amountPaise)} counts as unpaid again.
          The original stays in the history and can’t be removed. A payment can be reversed only once.
        </p>
        <div>
          <label htmlFor="reverse-reason" className="mb-1.5 block text-sm font-medium text-slate-700">Reason (optional)</label>
          <textarea id="reverse-reason" rows={2} maxLength={NOTES_MAX} value={reason} onChange={(e) => setReason(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 shadow-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100" />
        </div>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose} disabled={submitting}>Cancel</Button>
          <Button variant="danger" loading={submitting} onClick={() => onConfirm({ settlementId: settlement.id, reason, idempotencyKey: key.current })}>Reverse payment</Button>
        </div>
      </div>
    </Modal>
  )
}
