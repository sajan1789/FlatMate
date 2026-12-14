import { describe, expect, it } from 'vitest'
import { friendlyApiError } from './apiErrors'
import { countAdmins, memberActions, resolveActiveFlatId } from './flatRules'
import { formatInviteCode, invitationStatus, inviteLink, isValidInviteCode, normalizeInviteCode } from './inviteCode'

describe('invite codes', () => {
  it('normalises codes, dashed codes and pasted links', () => {
    expect(normalizeInviteCode(' abcd-ef12-3456 ')).toBe('ABCDEF123456')
    expect(normalizeInviteCode('https://flatmate.app/join/abcdef123456?utm=x')).toBe('ABCDEF123456')
    expect(normalizeInviteCode('http://localhost:5173/join/ABCD-EF12-3456')).toBe('ABCDEF123456')
    expect(normalizeInviteCode(null)).toBe('')
  })
  it('validates and formats', () => {
    expect(isValidInviteCode('ABCDEF123456')).toBe(true)
    expect(isValidInviteCode('SHORT')).toBe(false)
    expect(isValidInviteCode('abc')).toBe(false)
    expect(formatInviteCode('ABCDEF123456')).toBe('ABCD-EF12-3456')
    expect(inviteLink('ABCDEF123456', 'https://x.app')).toBe('https://x.app/join/ABCDEF123456')
  })
  it('classifies invitations', () => {
    const now = new Date('2026-03-10T00:00:00Z')
    const base = { revoked_at: null, expires_at: '2026-03-17T00:00:00Z', max_uses: null, use_count: 0 }
    expect(invitationStatus(base, now)).toBe('active')
    expect(invitationStatus({ ...base, revoked_at: '2026-03-09T00:00:00Z' }, now)).toBe('revoked')
    expect(invitationStatus({ ...base, expires_at: '2026-03-09T00:00:00Z' }, now)).toBe('expired')
    expect(invitationStatus({ ...base, max_uses: 2, use_count: 2 }, now)).toBe('used_up')
    expect(invitationStatus({ ...base, max_uses: 2, use_count: 1 }, now)).toBe('active')
  })
})

describe('active flat selection', () => {
  const flats = [{ id: 'a' }, { id: 'b' }]
  it('keeps a remembered flat the user still belongs to', () => expect(resolveActiveFlatId(flats, 'b')).toBe('b'))
  it('falls back to the first flat if the remembered one is gone', () => expect(resolveActiveFlatId(flats, 'zzz')).toBe('a'))
  it('is null with no flats', () => expect(resolveActiveFlatId([], 'a')).toBeNull())
})

describe('memberActions', () => {
  const admin = { userId: 'me', role: 'admin' }
  const other = { userId: 'u2', role: 'member' }
  it('lets an admin manage others, but not remove someone who has a balance', () => {
    expect(memberActions({ viewerId: 'me', viewerIsAdmin: true, member: other, adminCount: 1 }))
      .toMatchObject({ canRemove: true, canPromote: true, canDemote: false, canLeave: false })
    expect(memberActions({ viewerId: 'me', viewerIsAdmin: true, member: other, balancePaise: -500, adminCount: 1 }))
      .toMatchObject({ canRemove: false, removeReason: expect.stringMatching(/Settle/) })
  })
  it('never lets a plain member manage others', () => {
    expect(memberActions({ viewerId: 'u2', viewerIsAdmin: false, member: admin, adminCount: 1 }))
      .toEqual({ canLeave: false, canRemove: false, canPromote: false, canDemote: false })
  })
  it('allows demoting an admin only when another admin exists', () => {
    const second = { userId: 'u3', role: 'admin' }
    expect(memberActions({ viewerId: 'me', viewerIsAdmin: true, member: second, adminCount: 2 }).canDemote).toBe(true)
    expect(memberActions({ viewerId: 'me', viewerIsAdmin: true, member: second, adminCount: 1 }).canDemote).toBe(false)
  })
  it('blocks leaving with a balance, and the last admin leaving', () => {
    expect(memberActions({ viewerId: 'me', viewerIsAdmin: true, member: admin, balancePaise: 100, adminCount: 2 }))
      .toMatchObject({ canLeave: false, leaveReason: expect.stringMatching(/Settle/) })
    expect(memberActions({ viewerId: 'me', viewerIsAdmin: true, member: admin, adminCount: 1 }))
      .toMatchObject({ canLeave: false, leaveReason: expect.stringMatching(/another member an admin/) })
    expect(memberActions({ viewerId: 'u2', viewerIsAdmin: false, member: other, adminCount: 1 }).canLeave).toBe(true)
  })
  it('counts admins', () => expect(countAdmins([admin, other, { role: 'admin' }])).toBe(2))
})

describe('friendlyApiError', () => {
  it('shows our own database messages as they are', () => {
    expect(friendlyApiError({ code: 'P0001', message: 'You still have an outstanding balance. Settle up before leaving' })).toMatch(/outstanding balance/)
    expect(friendlyApiError({ code: '42501', message: 'Only a flat admin can do this' })).toBe('Only a flat admin can do this')
  })
  it('hides internals', () => {
    expect(friendlyApiError({ code: '42501', message: 'permission denied for table expenses' })).toMatch(/don’t have permission/)
    expect(friendlyApiError({ code: '23503', message: 'violates foreign key constraint "flats_created_by_fkey"' })).toBe('Something went wrong. Please try again.')
    expect(friendlyApiError({ code: '23514', message: 'check constraint "x"' })).toMatch(/isn’t allowed/)
  })
  it('handles network and expired sessions', () => {
    expect(friendlyApiError(new TypeError('Failed to fetch'))).toMatch(/Cannot reach/)
    expect(friendlyApiError({ code: 'PGRST301', message: 'JWT expired' })).toMatch(/session expired/)
    expect(friendlyApiError(null)).toBeNull()
  })
})

import { compactINR, formatDay, formatMonth } from './format'

describe('format helpers', () => {
  it('formats months without timezone drift', () => {
    expect(formatMonth('2026-03')).toBe('Mar 26')
    expect(formatMonth('2026-12', { long: true })).toBe('December 2026')
    expect(formatMonth('2026-01')).toBe('Jan 26')
  })
  it('formats stored calendar dates as the same day', () => {
    expect(formatDay('2026-03-05')).toBe('5 Mar 2026')
    expect(formatDay('2026-12-31')).toBe('31 Dec 2026')
  })
  it('abbreviates rupee amounts for chart axes', () => {
    expect(compactINR(0)).toBe('₹0')
    expect(compactINR(99900)).toBe('₹999')
    expect(compactINR(125000)).toBe('₹1.3k')
    expect(compactINR(1200000)).toBe('₹12k')
    expect(compactINR(15000000)).toBe('₹1.5L')
    expect(compactINR(2500000000)).toBe('₹2.5Cr')
  })
})

import { canChangeExpense, involvesFormerMember, personName, summarizePeople } from './people'

describe('people helpers', () => {
  const people = { a: { name: 'Asha', status: 'active' }, b: { name: 'Bala', status: 'active' }, c: { name: 'Chitra', status: 'left' } }
  it('names people, "You" for the viewer, and a fallback for unknown ids', () => {
    expect(personName(people, 'a', 'a')).toBe('You')
    expect(personName(people, 'b', 'a')).toBe('Bala')
    expect(personName(people, 'zzz', 'a')).toBe('Former member')
  })
  it('summarises participants with the viewer first and a +N tail', () => {
    expect(summarizePeople(people, ['b', 'a'], 'a')).toBe('You, Bala')
    expect(summarizePeople(people, ['b', 'a', 'c', 'x'], 'a', 2)).toBe('You, Bala +2 more')
  })
  it('detects expenses involving someone who left (read-only)', () => {
    expect(involvesFormerMember({ paidBy: 'a', shares: [{ userId: 'b' }] }, people)).toBe(false)
    expect(involvesFormerMember({ paidBy: 'a', shares: [{ userId: 'c' }] }, people)).toBe(true)
    expect(involvesFormerMember({ paidBy: 'c', shares: [{ userId: 'a' }] }, people)).toBe(true)
  })
  it('creator or admin can change an expense', () => {
    expect(canChangeExpense({ createdBy: 'a' }, 'a', false)).toBe(true)
    expect(canChangeExpense({ createdBy: 'a' }, 'b', false)).toBe(false)
    expect(canChangeExpense({ createdBy: 'a' }, 'b', true)).toBe(true)
  })
})
