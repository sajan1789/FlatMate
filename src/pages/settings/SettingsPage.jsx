import { UserX } from 'lucide-react'
import Button from '../../components/common/Button'
import Card from '../../components/common/Card'
import EmptyState from '../../components/common/EmptyState'
import PageHeader from '../../components/common/PageHeader'
import Spinner from '../../components/common/Spinner'
import InstallCard from '../../components/profile/InstallCard'
import DeleteAccountCard from '../../components/profile/DeleteAccountCard'
import ChangePasswordForm from '../../components/profile/ChangePasswordForm'
import ProfileForm from '../../components/profile/ProfileForm'
import SessionCard from '../../components/profile/SessionCard'
import { useProfile } from '../../hooks/useProfile'

export default function SettingsPage() {
  const { data: profile, isLoading, isError, refetch } = useProfile()

  return (
    <>
      <PageHeader title="Settings" description="Your profile and account security." />
      <div className="grid grid-cols-1 gap-6">
        {isLoading && <Card><Spinner label="Loading your profile" /></Card>}
        {isError && (
          <Card>
            <EmptyState icon={UserX} title="Couldn’t load your profile" description="Check your connection and try again."
              action={<Button onClick={() => refetch()}>Retry</Button>} />
          </Card>
        )}
        {!isLoading && !isError && !profile && (
          <Card>
            <EmptyState icon={UserX} title="Profile not found" description="Your account has no profile record. Sign out and back in, or contact support." />
          </Card>
        )}
        {profile && <ProfileForm key={profile.updated_at ?? profile.id} profile={profile} />}
        <InstallCard />
        <ChangePasswordForm />
        <SessionCard />
        <DeleteAccountCard />
      </div>
    </>
  )
}
