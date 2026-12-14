import { describe, expect, it } from 'vitest'
import { validateEmail, validateFullName, validatePassword, validatePasswordMatch, validateUpiId } from './validation'

describe('validateEmail', () => {
  it.each(['a@b.co', 'first.last+tag@sub.example.com', '  padded@example.com  '])('accepts %j', (v) => expect(validateEmail(v)).toBeNull())
  it.each(['', '   ', 'plain', 'a@b', '@b.com', 'a b@c.com', 'a@b.c', null, undefined])('rejects %j', (v) => expect(validateEmail(v)).toBeTruthy())
})

describe('validatePassword', () => {
  it('accepts 8+ chars with a letter and a digit', () => expect(validatePassword('flatmate1')).toBeNull())
  it('rejects empty, short, letters-only, digits-only and over-long', () => {
    expect(validatePassword('')).toMatch(/required/)
    expect(validatePassword('abc123')).toMatch(/at least 8/)
    expect(validatePassword('abcdefghij')).toMatch(/letter and one number/)
    expect(validatePassword('1234567890')).toMatch(/letter and one number/)
    expect(validatePassword(`a1${'x'.repeat(80)}`)).toMatch(/72/)
  })
})

describe('validatePasswordMatch', () => {
  it('requires a matching confirmation', () => {
    expect(validatePasswordMatch('abc12345', 'abc12345')).toBeNull()
    expect(validatePasswordMatch('abc12345', 'abc12346')).toMatch(/do not match/)
    expect(validatePasswordMatch('abc12345', '')).toMatch(/Confirm/)
  })
})

describe('validateFullName / validateUpiId', () => {
  it('validates names', () => {
    expect(validateFullName(' Asha ')).toBeNull()
    expect(validateFullName('  ')).toMatch(/required/)
    expect(validateFullName('x'.repeat(81))).toMatch(/80/)
  })
  it('treats UPI as optional but strict when given', () => {
    expect(validateUpiId('')).toBeNull()
    expect(validateUpiId('asha.k@okbank')).toBeNull()
    expect(validateUpiId('not a upi')).toMatch(/valid UPI/)
    expect(validateUpiId('@bank')).toMatch(/valid UPI/)
  })
})
