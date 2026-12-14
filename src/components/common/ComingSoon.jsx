import { Hammer } from 'lucide-react'
import Card from './Card'
import EmptyState from './EmptyState'
import PageHeader from './PageHeader'

/** Placeholder body for screens built in later phases. */
export default function ComingSoon({ title, description, phase, icon = Hammer }) {
  return (
    <>
      <PageHeader title={title} description={description} />
      <Card>
        <EmptyState icon={icon} title={`Coming in Phase ${phase}`} description="The layout and navigation are ready; this screen is built in a later phase." />
      </Card>
    </>
  )
}
