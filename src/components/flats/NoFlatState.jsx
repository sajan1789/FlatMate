import { Link } from 'react-router-dom'
import { Home, KeyRound, Plus } from 'lucide-react'
import Button from '../common/Button'
import Card from '../common/Card'
import EmptyState from '../common/EmptyState'

/** Shown instead of a page when the signed-in user does not belong to any flat yet. */
export default function NoFlatState() {
  return (
    <Card className="mx-auto mt-6 max-w-2xl">
      <EmptyState
        icon={Home}
        title="Set up your flat"
        description="Create a flat and invite your flatmates, or join one with an invitation code you were sent."
        action={
          <div className="flex flex-col gap-3 sm:flex-row">
            <Link to="/flats/new"><Button icon={Plus} className="w-full">Create a flat</Button></Link>
            <Link to="/join"><Button variant="secondary" icon={KeyRound} className="w-full">Join with a code</Button></Link>
          </div>
        }
      />
    </Card>
  )
}
