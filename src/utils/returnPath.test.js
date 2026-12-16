import { describe, expect, it } from 'vitest'
import { isSafeAppPath, rememberReturnPath, takeReturnPath } from './returnPath'

const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) } }

describe('return path after Google sign-in', () => {
  it('keeps an in-app path such as an invite link, once', () => {
    const s = memory()
    rememberReturnPath({ pathname: '/join/AB12CD', search: '?x=1' }, s)
    expect(takeReturnPath(s)).toBe('/join/AB12CD?x=1')
    expect(takeReturnPath(s)).toBe('/')
  })
  it('never stores or returns an outside address', () => {
    for (const bad of ['//evil.com', 'https://evil.com', '/\\evil.com', 'javascript:alert(1)', '/login', '/auth/callback', '']) {
      expect(isSafeAppPath(bad)).toBe(false)
    }
    const s = memory()
    s.setItem('flatmate.returnPath', '//evil.com')
    expect(takeReturnPath(s)).toBe('/')
  })
  it('goes home when there is no path or storage is blocked', () => {
    const s = memory()
    rememberReturnPath(null, s)
    expect(takeReturnPath(s)).toBe('/')
    const blocked = { getItem() { throw new Error('blocked') }, setItem() { throw new Error('blocked') }, removeItem() { throw new Error('blocked') } }
    expect(() => rememberReturnPath({ pathname: '/balances' }, blocked)).not.toThrow()
    expect(takeReturnPath(blocked)).toBe('/')
  })
})
