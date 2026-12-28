import { describe, expect, it, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import App from './App'
import { NAV } from '@/components/shared/nav-config'

describe('App', () => {
  beforeEach(() => {
    window.history.pushState({}, '', '/')
  })

  it('chưa có phiên → hiển thị trang landing công khai', async () => {
    render(<App />)
    // Landing là lazy route: chờ hero render xong (badge là text duy nhất).
    expect(
      await screen.findByText('Nền tảng điều phối mùa Giáng Sinh giáo xứ', {}, { timeout: 10_000 }),
    ).toBeDefined()
    // 'Đăng nhập' xuất hiện ở nav và ở khối CTA cuối trang.
    expect(screen.getAllByText('Đăng nhập').length).toBeGreaterThan(0)
    // Landing có liên kết tới trang đăng ký đồng hành.
    expect(
      screen.getAllByRole('link').some((a) => a.getAttribute('href') === '/register'),
    ).toBe(true)
  })

  it('route lạ → trang 404', async () => {
    window.history.pushState({}, '', '/khong-ton-tai')
    render(<App />)
    expect(await screen.findByText('Không tìm thấy trang', {}, { timeout: 10_000 })).toBeDefined()
  })

  it('NAV: COMMUNITY có seasons, areas, support, checklist, reports, volunteers và kho tổng; LEADER không duyệt mua', () => {
    const commItems = NAV.PARISH.flatMap((g) => g.items)
    const commPaths = commItems.map((i) => i.to)
    expect(commPaths).toContain('/community')
    expect(commPaths).toContain('/community/seasons')
    expect(commPaths).toContain('/community/areas')
    expect(commPaths).toContain('/community/volunteers')
    expect(commPaths).toContain('/community/support')
    expect(commPaths).toContain('/community/checklist')
    expect(commPaths).toContain('/community/reports')
    // Kho tổng + duyệt mua + quyên góp chuyển sang Ban hành giáo (BE role PARISH).
    expect(commPaths).toContain('/community/warehouse')
    expect(commPaths).toContain('/community/warehouse/distributions')
    expect(commPaths).toContain('/community/purchases')
    expect(commPaths).toContain('/community/donations')

    const parishItems = NAV.ADMIN.flatMap((g) => g.items)
    const parishPaths = parishItems.map((i) => i.to)
    // 11/11/2026: khu vực công tác + bản đồ nằm trong hub "Giáo xứ & cộng đoàn"
    // (không còn là mục menu riêng).
    expect(parishPaths).toContain('/parish/communities')
    expect(parishPaths).not.toContain('/parish/areas')
    expect(parishPaths).not.toContain('/parish/map')
    // 12/11/2026: mùa Giáng sinh cũng vào hub (ADMIN chỉ xem).
    expect(parishPaths).not.toContain('/parish/seasons')
    // ADMIN không đọc được /purchase-requests (BE trả 403) → không còn mục duyệt mua.
    expect(parishPaths).not.toContain('/parish/purchases')

    expect(NAV.COMMUNITY.flatMap(g => g.items).map(i => i.to)).toContain('/community-coordinator/purchases')

    const leaderPaths = NAV.LEADER.flatMap((g) => g.items).map((i) => i.to)
    // BE chỉ cho PARISH duyệt mua → LEADER không còn mục duyệt mua.
    expect(leaderPaths).not.toContain('/leader/purchases')
  })
})
