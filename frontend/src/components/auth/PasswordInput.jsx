import { Eye, EyeOff } from 'lucide-react'
import { useState } from 'react'

import { Input } from '../ui/Input'

export function PasswordInput({ id, label, error, ...props }) {
  const [visible, setVisible] = useState(false)

  return (
    <div className="relative">
      <Input
        id={id}
        label={label}
        error={error}
        type={visible ? 'text' : 'password'}
        inputClassName="pr-12"
        {...props}
      />
      <button
        type="button"
        onClick={() => setVisible((current) => !current)}
        aria-label={visible ? 'Hide password' : 'Show password'}
        aria-pressed={visible}
        className="absolute right-1.5 top-[30px] grid h-8 w-8 place-items-center rounded-[var(--radius-sm)] text-[var(--color-muted)] hover:bg-[var(--color-brand-soft)] hover:text-[var(--color-ink)]"
      >
        {visible ? <EyeOff size={18} /> : <Eye size={18} />}
      </button>
    </div>
  )
}
