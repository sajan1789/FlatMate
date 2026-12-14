import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Building2 } from 'lucide-react'
import Alert from '../../components/common/Alert'
import Button from '../../components/common/Button'
import Card, { CardBody } from '../../components/common/Card'
import Input from '../../components/common/Input'
import PageHeader from '../../components/common/PageHeader'
import { useFlat } from '../../hooks/useFlat'
import { useCreateFlat } from '../../hooks/useFlats'
import { friendlyApiError } from '../../utils/apiErrors'

export default function CreateFlatPage() {
  const navigate = useNavigate()
  const { flats, setActiveFlatId } = useFlat()
  const create = useCreateFlat()
  const [name, setName] = useState('')
  const [error, setError] = useState(null)

  const submit = (event) => {
    event.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) return setError('Give your flat a name')
    if (trimmed.length > 80) return setError('Name must be 80 characters or fewer')
    setError(null)
    create.mutate(trimmed, {
      onSuccess: (flatId) => {
        setActiveFlatId(flatId)
        navigate('/flat', { replace: true, state: { justCreated: true } })
      },
    })
  }

  return (
    <div className="mx-auto max-w-lg">
      <PageHeader title="Create a flat" description="You’ll be its admin and can invite your flatmates next." />
      <Card>
        <CardBody>
          <form onSubmit={submit} noValidate className="space-y-4">
            {create.isError && <Alert variant="error">{friendlyApiError(create.error)}</Alert>}
            <Input label="Flat name" icon={Building2} placeholder="e.g. 4B Lake View" value={name} maxLength={80} autoFocus
              onChange={(e) => { setName(e.target.value); setError(null) }} error={error} />
            <div className="flex gap-3">
              <Button type="submit" loading={create.isPending}>Create flat</Button>
              {flats.length > 0 && <Link to="/flat"><Button variant="secondary">Cancel</Button></Link>}
            </div>
          </form>
        </CardBody>
      </Card>
    </div>
  )
}
