import { Download, Share, Smartphone } from 'lucide-react'
import Button from '../common/Button'
import Card, { CardBody, CardHeader } from '../common/Card'
import { useInstallPrompt } from '../../hooks/useInstallPrompt'

/** Offers to install FlatMate on the home screen. Hidden when it is already installed or the browser can't. */
export default function InstallCard() {
  const { installed, canInstall, iosHint, install } = useInstallPrompt()
  if (installed) return null
  if (!canInstall && !iosHint) return null
  return (
    <Card>
      <CardHeader title="Install FlatMate" description="Open it from your home screen like any other app, full screen." />
      <CardBody className="flex flex-col items-start gap-3">
        {canInstall && <Button icon={Download} onClick={install}>Install app</Button>}
        {iosHint && (
          <p className="flex items-start gap-2 text-sm text-slate-600">
            <Smartphone className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>On iPhone: tap <Share className="inline size-4 align-text-bottom" aria-label="Share" /> in Safari, then <strong>Add to Home Screen</strong>.</span>
          </p>
        )}
      </CardBody>
    </Card>
  )
}
