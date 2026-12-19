import { describe, expect, it } from 'vitest'
import { canManageArea, isAssignable } from './ownership'
import type { User } from '@/types'

const user = (role: User['role'], communityId?: string): User => ({ id: 'u', name: '', email: '', role, parishId: 'p', communityId, skills: [], points: 0, avatarHue: 0, status: 'ACTIVE' })
describe('ownership and assignee eligibility', () => {
  it('PARISH reads all areas but only manages parish-owned records', () => {
    expect(canManageArea(user('PARISH'), {})).toBe(true)
    expect(canManageArea(user('PARISH'), { communityId: 'a' })).toBe(false)
  })
  it('COMMUNITY manages its unit only and cannot use a missing unit', () => {
    expect(canManageArea(user('COMMUNITY', 'a'), { communityId: 'a' })).toBe(true)
    expect(canManageArea(user('COMMUNITY', 'a'), { communityId: 'b' })).toBe(false)
    expect(canManageArea(user('COMMUNITY'), {})).toBe(false)
    expect(canManageArea(user('LEADER', 'a'), { communityId: 'a' })).toBe(false)
  })
  it('requires active status, exact role, parish and null-safe unit equality', () => {
    const leader = user('LEADER')
    expect(isAssignable(leader, 'LEADER', null, 'p')).toBe(true)
    expect(isAssignable(leader, 'LEADER', 'a', 'p')).toBe(false)
    expect(isAssignable(leader, 'MO', null, 'p')).toBe(false)
    expect(isAssignable(leader, 'LEADER', null, 'q')).toBe(false)
    expect(isAssignable({ ...leader, status: 'INACTIVE' }, 'LEADER', null, 'p')).toBe(false)
    expect(isAssignable({ ...leader, status: 'LOCKED' }, 'LEADER', null, 'p')).toBe(false)
  })
})
