/** Form validators. Each returns an error message, or null when the value is fine. */

export const PASSWORD_MIN_LENGTH = 8

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const UPI_PATTERN = /^[a-zA-Z0-9._-]{2,64}@[a-zA-Z][a-zA-Z0-9]{1,31}$/

export function validateEmail(value) {
  const email = String(value ?? '').trim()
  if (!email) return 'Email is required'
  if (email.length > 254 || !EMAIL_PATTERN.test(email)) return 'Enter a valid email address'
  return null
}

export function validatePassword(value) {
  const password = String(value ?? '')
  if (!password) return 'Password is required'
  if (password.length < PASSWORD_MIN_LENGTH) return `Use at least ${PASSWORD_MIN_LENGTH} characters`
  if (password.length > 72) return 'Password must be 72 characters or fewer'
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) return 'Include at least one letter and one number'
  return null
}

export function validatePasswordMatch(password, confirmation) {
  if (!confirmation) return 'Confirm your password'
  return password === confirmation ? null : 'Passwords do not match'
}

export function validateFullName(value) {
  const name = String(value ?? '').trim()
  if (!name) return 'Full name is required'
  if (name.length > 80) return 'Name must be 80 characters or fewer'
  return null
}

/** UPI ID is optional. */
export function validateUpiId(value) {
  const upi = String(value ?? '').trim()
  if (!upi) return null
  return UPI_PATTERN.test(upi) ? null : 'Enter a valid UPI ID, e.g. name@bank'
}

/** Returns the first non-null error of an { field: error } map, or null if there are none. */
export const hasErrors = (errors) => Object.values(errors).some(Boolean)
