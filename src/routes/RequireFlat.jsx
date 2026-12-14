import { Outlet } from 'react-router-dom'
import { CloudOff } from 'lucide-react'
import Button from '../components/common/Button'
import Card from '../components/common/Card'
import EmptyState from '../components/common/EmptyState'
import Spinner from '../components/common/Spinner'
import NoFlatState from '../components/flats/NoFlatState'
import { useFlat } from '../hooks/useFlat'
import { friendlyApiError } from '../utils/apiErrors'

/** Pages that only make sense inside a flat. With no flat, guide the user to create or join one. */
export default function RequireFlat() {
  const { flats, loading, error, refetch } = useFlat()
  if (loading) return <Spinner label="Loading your flats" />
  if (error) {
    return (
      <Card className="mt-6">
        <EmptyState icon={CloudOff} title="Couldn’t load your flats" description={friendlyApiError(error)} action={<Button onClick={() => refetch()}>Retry</Button>} />
      </Card>
    )
  }
  return flats.length === 0 ? <NoFlatState /> : <Outlet />
}
