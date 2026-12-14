import { useState } from 'react'
import { Check, Copy } from 'lucide-react'
import Button from './Button'

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    // Older browsers / non-secure contexts: fall back to a temporary textarea.
    const area = document.createElement('textarea')
    area.value = text
    area.style.position = 'fixed'
    area.style.opacity = '0'
    document.body.appendChild(area)
    area.select()
    const ok = document.execCommand('copy')
    area.remove()
    return ok
  }
}

export default function CopyButton({ text, label = 'Copy', variant = 'secondary', size = 'sm' }) {
  const [state, setState] = useState('idle')
  const onClick = async () => {
    setState((await copyText(text)) ? 'copied' : 'failed')
    setTimeout(() => setState('idle'), 2000)
  }
  return (
    <Button variant={variant} size={size} icon={state === 'copied' ? Check : Copy} onClick={onClick}>
      {state === 'copied' ? 'Copied' : state === 'failed' ? 'Copy failed' : label}
    </Button>
  )
}
