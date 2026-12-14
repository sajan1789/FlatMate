import { Link } from 'react-router-dom'
import { SearchX } from 'lucide-react'
import Button from '../components/common/Button'
import Card from '../components/common/Card'
import EmptyState from '../components/common/EmptyState'

export default function NotFoundPage() {
  return (
    <Card className="mt-6">
      <EmptyState
        icon={SearchX}
        title="Page not found"
        description="The page you are looking for does not exist or has moved."
        action={<Link to="/"><Button>Back to dashboard</Button></Link>}
      />
    </Card>
  )
}
