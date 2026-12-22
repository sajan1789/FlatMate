import { cn } from '../../utils/cn'

const initials = (name = '') =>
  name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join('') || '?'

export default function Avatar({ name, src, size = 'md', className }) {
  const dimension = { xs: 'size-6 text-[9px] tracking-tighter', sm: 'size-8 text-xs', md: 'size-10 text-sm', lg: 'size-14 text-lg' }[size]
  // Only https images are ever loaded (the database enforces the same rule).
  return typeof src === 'string' && src.startsWith('https://') ? (
    <img src={src} alt="" className={cn('rounded-full object-cover', dimension, className)} />
  ) : (
    <span
      aria-hidden
      className={cn('inline-flex shrink-0 items-center justify-center rounded-full bg-brand-100 font-semibold text-brand-700', dimension, className)}
    >
      {initials(name)}
    </span>
  )
}
