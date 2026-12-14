/** Joins class names, skipping falsy values. Tiny stand-in for the `clsx` package. */
export function cn(...parts) {
  return parts.filter(Boolean).join(' ')
}
