import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { KeyRound, Users } from 'lucide-react'
import Alert from '../../components/common/Alert'
import Button from '../../components/common/Button'
import Card, { CardBody } from '../../components/common/Card'
import Input from '../../components/common/Input'
import PageHeader from '../../components/common/PageHeader'
import Spinner from '../../components/common/Spinner'
import { useFlat } from '../../hooks/useFlat'
import { useInvitationPreview, useJoinFlat } from '../../hooks/useFlats'
import { friendlyApiError } from '../../utils/apiErrors'
import { isValidInviteCode, normalizeInviteCode } from '../../utils/inviteCode'

/** /join (type a code or paste a link) and /join/:code (opened from an invite link). */
export default function JoinFlatPage() {
  const { code: urlCode } = useParams()
  const navigate = useNavigate()
  const { flats, setActiveFlatId } = useFlat()
  const join = useJoinFlat()
  const [input, setInput] = useState('')
  const [submitted, setSubmitted] = useState(null)
  const [inputError, setInputError] = useState(null)

  const code = urlCode ? normalizeInviteCode(urlCode) : submitted
  const valid = Boolean(code) && isValidInviteCode(code)
  const preview = useInvitationPreview(code, valid)
  const alreadyMember = preview.data && flats.some((flat) => flat.id === preview.data.flat_id)

  const check = (event) => {
    event.preventDefault()
    const next = normalizeInviteCode(input)
    if (!isValidInviteCode(next)) return setInputError('That doesn’t look like an invitation code')
    setInputError(null)
    setSubmitted(next)
  }

  const confirmJoin = () =>
    join.mutate(code, {
      onSuccess: (flatId) => {
        setActiveFlatId(flatId)
        navigate('/flat', { replace: true, state: { joined: true } })
      },
    })

  const showForm = !urlCode && !submitted
  const invalidLink = (urlCode && !valid) || (valid && preview.isSuccess && !preview.data)

  return (
    <div className="mx-auto max-w-lg">
      <PageHeader title="Join a flat" description="Use the invitation link or code an admin sent you." />
      <Card>
        <CardBody className="space-y-4">
          {showForm && (
            <form onSubmit={check} noValidate className="space-y-4">
              <Input label="Invitation code or link" icon={KeyRound} placeholder="ABCD-EF12-3456" value={input} autoFocus autoCapitalize="characters"
                onChange={(e) => { setInput(e.target.value); setInputError(null) }} error={inputError} />
              <Button type="submit">Continue</Button>
            </form>
          )}

          {valid && preview.isLoading && <Spinner label="Checking invitation" />}
          {valid && preview.isError && <Alert variant="error">{friendlyApiError(preview.error)}</Alert>}

          {invalidLink && (
            <>
              <Alert variant="error" title="This invitation can’t be used">It may have expired, been revoked, or reached its limit. Ask an admin for a new one.</Alert>
              <Link to="/join"><Button variant="secondary">Enter a different code</Button></Link>
            </>
          )}

          {preview.data && (
            <div className="space-y-5">
              <div className="flex items-center gap-4 rounded-xl bg-brand-50 p-4">
                <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-white text-brand-600 shadow-sm"><Users className="size-6" aria-hidden /></span>
                <div className="min-w-0">
                  <p className="truncate text-base font-semibold text-slate-900">{preview.data.flat_name}</p>
                  <p className="text-sm text-slate-600">{preview.data.member_count} {preview.data.member_count === 1 ? 'member' : 'members'}</p>
                </div>
              </div>
              {alreadyMember && <Alert variant="info">You’re already in this flat.</Alert>}
              {join.isError && <Alert variant="error">{friendlyApiError(join.error)}</Alert>}
              <div className="flex gap-3">
                <Button onClick={confirmJoin} loading={join.isPending}>{alreadyMember ? 'Open flat' : 'Join flat'}</Button>
                <Link to={flats.length ? '/flat' : '/'}><Button variant="secondary">Not now</Button></Link>
              </div>
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  )
}
