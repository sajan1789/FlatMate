import Alert from './Alert'
import Button from './Button'
import Modal from './Modal'

/** "Are you sure?" dialog. Shows the server's error inline if the action fails. */
export default function ConfirmDialog({ open, title, message, confirmLabel = 'Confirm', danger = false, loading = false, error, onConfirm, onCancel }) {
  return (
    <Modal
      open={open}
      onClose={onCancel}
      title={title}
      footer={
        <>
          <Button variant="secondary" onClick={onCancel} disabled={loading}>Cancel</Button>
          <Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm} loading={loading}>{confirmLabel}</Button>
        </>
      }
    >
      <p className="text-sm text-slate-600">{message}</p>
      {error && <Alert variant="error" className="mt-4">{error}</Alert>}
    </Modal>
  )
}
