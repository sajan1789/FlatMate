import { useState } from 'react'
import { Eye, EyeOff, Lock } from 'lucide-react'
import Input from './Input'

export default function PasswordInput(props) {
  const [visible, setVisible] = useState(false)
  return (
    <Input
      icon={Lock}
      {...props}
      type={visible ? 'text' : 'password'}
      endSlot={
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? 'Hide password' : 'Show password'}
          className="flex size-9 items-center justify-center rounded-lg text-slate-400 hover:text-slate-600"
        >
          {visible ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
        </button>
      }
    />
  )
}
