import type { Role } from '@/types'
export const BE_ROLES = ['ADMIN', 'PARISH', 'COMMUNITY', 'LEADER', 'MO', 'VOLUNTEER'] as const
export type BeRole = (typeof BE_ROLES)[number]
export function isBeRole(role?: string): role is BeRole {
  return Boolean(role && BE_ROLES.includes(role as BeRole))
}
export function normalizeRole(value?: string): Role | undefined {
  const code = value?.trim().toUpperCase()
  return isBeRole(code) ? code as Role : undefined
}
export const BE_TO_WEB_ROLE = Object.fromEntries(BE_ROLES.map(role => [role, role]))
export function beRoleCanAccess(role: string, allowed: readonly string[]): boolean {
  const canonical = normalizeRole(role)
  return Boolean(canonical && allowed.includes(canonical))
}
