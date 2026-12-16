import { Link } from 'react-router-dom'
import { Plus } from 'lucide-react'
import Button from '../../components/common/Button'
import PageHeader from '../../components/common/PageHeader'
import ExpenseBrowser from '../../components/expenses/ExpenseBrowser'

export default function ActivityPage() {
  return (
    <>
      <PageHeader
        title="Flat Activity"
        description="Every expense in the flat. Seeing one here doesn’t mean you owe anything for it."
        action={<Link to="/expenses/new" className="hidden sm:block"><Button icon={Plus}>Add expense</Button></Link>}
      />
      <ExpenseBrowser scope="all" showAddedBy emptyTitle="No expenses yet" emptyDescription="Add the first shared expense for your flat." />
    </>
  )
}
