import type { Role } from '@/types'
const PREFIX: Record<Role, string> = {
  ADMIN: 'parish', PARISH: 'community', COMMUNITY: 'community-coordinator',
  LEADER: 'leader', MO: 'material-officer', VOLUNTEER: 'volunteer',
}
export function rolePrefix(role: Role): string { return PREFIX[role] }
export function roleHomePath(role: Role): string { return '/' + rolePrefix(role) }
