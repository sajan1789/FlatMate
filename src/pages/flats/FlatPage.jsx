import { useState } from 'react'
import { useLocation } from 'react-router-dom'
import { Pencil } from 'lucide-react'
import Alert from '../../components/common/Alert'
import Badge from '../../components/common/Badge'
import Button from '../../components/common/Button'
import Input from '../../components/common/Input'
import PageHeader from '../../components/common/PageHeader'
import InvitationPanel from '../../components/flats/InvitationPanel'
import MemberList from '../../components/flats/MemberList'
import { useFlat } from '../../hooks/useFlat'
import { useRenameFlat } from '../../hooks/useFlats'
import { friendlyApiError } from '../../utils/apiErrors'

function RenameForm({ flat, onDone }) {
  const rename = useRenameFlat()
  const [name, setName] = useState(flat.name)
  const [error, setError] = useState(null)

  const submit = (event) => {
    event.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) return setError('Flat name is required')
    if (trimmed.length > 80) return setError('Name must be 80 characters or fewer')
    setError(null)
    if (trimmed === flat.name) return onDone()
    rename.mutate({ flatId: flat.id, name: trimmed }, { onSuccess: onDone })
  }

  return (
    <form onSubmit={submit} noValidate className="flex max-w-md flex-col gap-2 sm:flex-row sm:items-start">
      <Input className="flex-1" aria-label="Flat name" value={name} onChange={(e) => { setName(e.target.value); setError(null) }} error={error ?? (rename.isError ? friendlyApiError(rename.error) : null)} maxLength={80} autoFocus />
      <div className="flex gap-2">
        <Button type="submit" loading={rename.isPending}>Save</Button>
        <Button variant="secondary" onClick={onDone} disabled={rename.isPending}>Cancel</Button>
      </div>
    </form>
  )
}

export default function FlatPage() {
  const { activeFlat, isAdmin } = useFlat()
  const location = useLocation()
  const [renaming, setRenaming] = useState(false)

  return (
    <>
      <PageHeader
        title={activeFlat.name}
        description="Members, roles and invitations."
        action={
          <div className="flex items-center gap-2">
            <Badge tone={isAdmin ? 'brand' : 'slate'}>{isAdmin ? 'You are an admin' : 'You are a member'}</Badge>
            {isAdmin && !renaming && <Button variant="secondary" size="sm" icon={Pencil} onClick={() => setRenaming(true)}>Rename</Button>}
          </div>
        }
      />
      <div className="grid grid-cols-1 gap-6">
        {location.state?.justCreated && (
          <Alert variant="success" title="Your flat is ready">Invite your flatmates with a link below, then start adding expenses.</Alert>
        )}
        {location.state?.joined && <Alert variant="success" title={`You joined ${activeFlat.name}`}>Say hi to your flatmates.</Alert>}
        {renaming && <RenameForm flat={activeFlat} onDone={() => setRenaming(false)} />}
        <MemberList />
        {isAdmin ? <InvitationPanel /> : (
          <Alert variant="info">Only flat admins can create invitation links. Ask an admin to invite someone.</Alert>
        )}
      </div>
    </>
  )
}
