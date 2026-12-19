import type { User, WorkArea } from '@/types'

export function canManageArea(user: User | null | undefined, area: Pick<WorkArea, 'communityId'>): boolean {
  if (!user) return false
  if (user.role === 'PARISH') return !area.communityId
  return user.role === 'COMMUNITY' && Boolean(user.communityId) && user.communityId === area.communityId
}

export function isAssignable(user: User, role: 'LEADER' | 'MO', communityId?: string | null, parishId?: string): boolean {
  return user.role === role && user.status === 'ACTIVE' &&
    (user.communityId ?? null) === (communityId || null) && (!parishId || user.parishId === parishId)
}
