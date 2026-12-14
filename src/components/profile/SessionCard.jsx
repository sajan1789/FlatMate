import { useState } from 'react'
import { LogOut } from 'lucide-react'
import Alert from '../common/Alert'
import Button from '../common/Button'
import Card, { CardBody, CardHeader } from '../common/Card'
import { useAuth } from '../../hooks/useAuth'

export default function SessionCard() {
  const { signOut } = useAuth()
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState(false)

  const run = async (kind, options) => {
    setBusy(kind)
    setError(false)
    try {
      await signOut(options)
    } catch {
      setError(true) // the session is still cleared on this device
    } finally {
      setBusy(null)
    }
  }

  return (
    <Card>
      <CardHeader title="Sessions" description="Sign out of this device, or of every device at once." />
      <CardBody className="space-y-4">
        {error && <Alert variant="warning">We couldn’t reach the server, but you’ve been signed out on this device.</Alert>}
        <div className="flex flex-wrap gap-3">
          <Button variant="secondary" icon={LogOut} loading={busy === 'local'} disabled={Boolean(busy)} onClick={() => run('local')}>Sign out</Button>
          <Button variant="ghost" loading={busy === 'all'} disabled={Boolean(busy)} onClick={() => run('all', { everywhere: true })}>Sign out everywhere</Button>
        </div>
      </CardBody>
    </Card>
  )
}
