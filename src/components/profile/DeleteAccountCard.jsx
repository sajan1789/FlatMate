import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { TriangleAlert } from 'lucide-react'
import Alert from '../common/Alert'
import Button from '../common/Button'
import Card, { CardBody, CardHeader } from '../common/Card'
import Input from '../common/Input'
import Modal from '../common/Modal'
import { useAuth } from '../../hooks/useAuth'
import { deleteMyAccount } from '../../services/profileService'
import { friendlyApiError } from '../../utils/apiErrors'

/** Danger zone: close the account. The server enforces the real rules; this only guides. */
export default function DeleteAccountCard() {
  const { signOut } = useAuth()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  const close = () => { if (busy) return; setOpen(false); setTyped(''); setError(null) }
  const confirm = async () => {
    setBusy(true)
    setError(null)
    try {
      await deleteMyAccount()
    } catch (e) {
      setError(friendlyApiError(e))
      setBusy(false)
      return
    }
    try { await signOut() } catch { /* the account is closed; the local session is cleared anyway */ }
    navigate('/login', { replace: true, state: { message: 'Your account has been deleted.' } })
  }

  return (
    <Card className="border-red-200">
      <CardHeader title="Delete account" description="Permanently close your FlatMate account." />
      <CardBody className="space-y-3">
        <p className="text-sm text-slate-600">
          Your name, photo, email and UPI ID are removed and flatmates will see “Deleted user”. The expenses and payments you took part in
          stay on record, unchanged, so everyone’s balances remain correct. You can’t delete your account while you owe or are owed money,
          or while you are the only admin of a flat that still has other members.
        </p>
        <Button variant="danger" icon={TriangleAlert} onClick={() => setOpen(true)}>Delete my account…</Button>
      </CardBody>
      <Modal open={open} onClose={close} title="Delete your account?" description="This can’t be undone."
        footer={<>
          <Button variant="secondary" onClick={close} disabled={busy}>Cancel</Button>
          <Button variant="danger" onClick={confirm} loading={busy} disabled={typed !== 'DELETE'}>Delete account</Button>
        </>}>
        <div className="space-y-4">
          {error && <Alert variant="error">{error}</Alert>}
          <Input label="Type DELETE to confirm" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" spellCheck={false} />
        </div>
      </Modal>
    </Card>
  )
}
