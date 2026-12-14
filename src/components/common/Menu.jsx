import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { cn } from '../../utils/cn'

/**
 * Small dropdown menu. `trigger({ open, props })` renders the opening button.
 * items: { label, icon, onClick, to, danger, disabled, hint, active } or { separator: true }
 */
export default function Menu({ trigger, items, align = 'right', className }) {
  const [open, setOpen] = useState(false)
  const root = useRef(null)

  useEffect(() => {
    if (!open) return undefined
    const close = (event) => { if (!root.current?.contains(event.target)) setOpen(false) }
    const onKey = (event) => { if (event.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', onKey) }
  }, [open])

  return (
    <div ref={root} className={cn('relative', className)}>
      {trigger({ open, props: { onClick: () => setOpen((o) => !o), 'aria-haspopup': 'menu', 'aria-expanded': open } })}
      {open && (
        <div role="menu" className={cn('absolute z-40 mt-2 min-w-56 max-w-xs rounded-xl border border-slate-200 bg-white py-1.5 shadow-pop', align === 'right' ? 'right-0' : 'left-0')}>
          {items.map((item, index) => {
            if (item.separator) return <div key={`sep-${index}`} role="separator" className="my-1.5 border-t border-slate-100" />
            const Icon = item.icon
            const classes = cn(
              'flex w-full items-start gap-2.5 px-3.5 py-2 text-left text-sm',
              item.disabled ? 'cursor-not-allowed text-slate-400' : item.danger ? 'text-red-600 hover:bg-red-50' : 'text-slate-700 hover:bg-slate-50',
              item.active && 'font-medium text-brand-700',
            )
            const body = (
              <>
                {Icon && <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />}
                <span className="min-w-0">
                  <span className="block truncate">{item.label}</span>
                  {item.hint && <span className="block text-xs font-normal text-slate-500">{item.hint}</span>}
                </span>
              </>
            )
            const done = () => setOpen(false)
            return item.to && !item.disabled ? (
              <Link key={item.label} role="menuitem" to={item.to} onClick={done} className={classes}>{body}</Link>
            ) : (
              <button key={item.label} role="menuitem" type="button" disabled={item.disabled} className={classes}
                onClick={() => { done(); item.onClick?.() }}>{body}</button>
            )
          })}
        </div>
      )}
    </div>
  )
}
