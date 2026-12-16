import { Link } from 'react-router-dom'
import { Plus } from 'lucide-react'
import Button from '../../components/common/Button'
import PageHeader from '../../components/common/PageHeader'
import ExpenseBrowser from '../../components/expenses/ExpenseBrowser'

export default function MyExpensesPage() {
  return (
    <>
      <PageHeader
        title="My Expenses"
        description="Only the expenses you take part in, with your share of each."
        action={<Link to="/expenses/new" className="hidden sm:block"><Button icon={Plus}>Add expense</Button></Link>}
      />
      <ExpenseBrowser scope="mine" emptyTitle="Nothing shared with you yet" emptyDescription="Expenses you take part in will appear here, with your share of each." />
    </>
  )
}
