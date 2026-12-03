import { describe, expect, it } from 'vitest'
import { isSegmentPrefix, matchesNavPattern, resolveActiveNavTo } from './nav-active'
import { NAV, NAV_ALIASES } from './nav-config'
import type { Role } from '@/types'

const itemsOf = (role: Role) => NAV[role].flatMap((g) => g.items)
const activeOf = (role: Role, pathname: string) =>
  resolveActiveNavTo(itemsOf(role), pathname, {
    homePath: `/${role === 'MATERIAL_OFFICER' ? 'material-officer' : role.toLowerCase()}`,
    aliases: NAV_ALIASES[role] ?? [],
  })

describe('isSegmentPrefix', () => {
  it('khớp chính xác và khớp theo đoạn path', () => {
    expect(isSegmentPrefix('/community/warehouse', '/community/warehouse')).toBe(true)
    expect(isSegmentPrefix('/community/warehouse/returns', '/community/warehouse')).toBe(true)
  })

  it('không khớp khi khác đoạn (chỉ là tiền tố chuỗi)', () => {
    expect(isSegmentPrefix('/material-officer/purchases-confirm', '/material-officer/purchases')).toBe(false)
    expect(isSegmentPrefix('/material-officer/support-materials', '/material-officer/support')).toBe(false)
  })
})

describe('matchesNavPattern', () => {
  it('so khớp pattern có tham số', () => {
    expect(matchesNavPattern('/leader/areas/a1/builder', '/leader/areas/:id/builder')).toBe(true)
    expect(matchesNavPattern('/leader/areas/a1/builder/x', '/leader/areas/:id/builder')).toBe(false)
    expect(matchesNavPattern('/leader/areas//builder', '/leader/areas/:id/builder')).toBe(false)
  })
})

describe('resolveActiveNavTo — sidebar chỉ sáng MỘT mục', () => {
  it('trang con của Kho tổng không làm sáng "Kho tổng"', () => {
    // Trước 03/12/2026: cả "Kho tổng" và "Phát hành" cùng sáng.
    expect(activeOf('COMMUNITY', '/community/warehouse')).toBe('/community/warehouse')
    expect(activeOf('COMMUNITY', '/community/warehouse/distributions')).toBe(
      '/community/warehouse/distributions',
    )
    expect(activeOf('COMMUNITY', '/community/warehouse/returns')).toBe('/community/warehouse/returns')
  })

  it('dashboard chỉ sáng khi đúng URL dashboard', () => {
    expect(activeOf('COMMUNITY', '/community')).toBe('/community')
    expect(activeOf('COMMUNITY', '/community/areas')).toBe('/community/areas')
    expect(activeOf('PARISH', '/parish/categories')).toBe('/parish/categories')
  })

  it('trang chi tiết sáng mục danh sách tương ứng', () => {
    expect(activeOf('COMMUNITY', '/community/purchases/p1')).toBe('/community/purchases')
    expect(activeOf('MATERIAL_OFFICER', '/material-officer/purchases-confirm')).toBe(
      '/material-officer/purchases-confirm',
    )
    expect(activeOf('MATERIAL_OFFICER', '/material-officer/purchases/p1')).toBe(
      '/material-officer/purchases',
    )
    expect(activeOf('MATERIAL_OFFICER', '/material-officer/support-materials')).toBe(
      '/material-officer/support-materials',
    )
  })

  it('alias: trang không có mục riêng vẫn sáng đúng một mục', () => {
    expect(activeOf('LEADER', '/leader/areas/a1/builder')).toBe('/leader/tasks')
    expect(activeOf('LEADER', '/leader/areas/a1/designer')).toBe('/leader/tasks')
    expect(activeOf('PARISH', '/parish/areas/a1/tasks')).toBe('/parish/communities')
    expect(activeOf('PARISH', '/parish/areas/a1/designer')).toBe('/parish/communities')
  })

  it('URL ngoài menu → null (không mục nào sáng)', () => {
    expect(activeOf('LEADER', '/leader/purchases')).toBeNull()
    expect(activeOf('PARISH', '/parish/khong-ton-tai')).toBeNull()
  })

  it('mỗi role: mọi mục menu tự sáng chính nó, và chỉ một mục', () => {
    for (const role of Object.keys(NAV) as Role[]) {
      const items = itemsOf(role)
      for (const item of items) {
        const active = activeOf(role, item.to)
        expect(active, `${role} ${item.to}`).toBe(item.to)
        // Bất biến: tại một URL chỉ có đúng một mục thoả điều kiện tô sáng.
        expect(items.filter((i) => i.to === active)).toHaveLength(1)
      }
    }
  })
})
