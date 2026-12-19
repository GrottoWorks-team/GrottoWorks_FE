import { describe, expect, it } from 'vitest'
import { BE_ROLES, normalizeRole, beRoleCanAccess } from './roleMapping'
import { roleHomePath } from './roles'
describe('canonical backend roles', () => {
  it.each(BE_ROLES)('preserves %s', role => expect(normalizeRole(role)).toBe(role))
  it('separates parish and community access', () => {
    expect(beRoleCanAccess('PARISH', ['COMMUNITY'])).toBe(false)
    expect(beRoleCanAccess('COMMUNITY', ['PARISH'])).toBe(false)
    expect(beRoleCanAccess('ADMIN', ['PARISH'])).toBe(false)
    expect(beRoleCanAccess('COMMUNITY', ['COMMUNITY'])).toBe(true)
  })
  it.each(['', 'UNKNOWN', 'MATERIAL_OFFICER', 'COMMUNITY_ADMIN'])('rejects unsupported role %s', value => expect(normalizeRole(value)).toBeUndefined())
  it('normalizes case and whitespace', () => expect(normalizeRole(' community ')).toBe('COMMUNITY'))
  it('preserves old links and gives the coordinator a separate home', () => {
    expect(roleHomePath('ADMIN')).toBe('/parish')
    expect(roleHomePath('PARISH')).toBe('/community')
    expect(roleHomePath('COMMUNITY')).toBe('/community-coordinator')
    expect(roleHomePath('MO')).toBe('/material-officer')
    expect(roleHomePath('VOLUNTEER')).toBe('/volunteer')
  })
})
