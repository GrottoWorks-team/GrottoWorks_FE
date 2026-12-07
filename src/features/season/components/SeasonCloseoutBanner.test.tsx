// 07/12/2026 — banner nhắc việc cuối mùa phải đúng trạng thái: chỉ nhắc khi còn việc thật.
import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { SeasonCloseoutBanner } from './SeasonCloseoutBanner'

let currentRole = 'COMMUNITY'
let currentSeasons: { id: string; year: number; name: string; status: string; settledAt?: string | null; endDate?: string }[] = []
let currentSeasonId = 'season-1'

function isoDate(daysFromNow: number): string {
  const date = new Date()
  date.setDate(date.getDate() + daysFromNow)
  return date.toISOString().slice(0, 10)
}

vi.mock('@/lib/auth', () => ({
  useAuth: () => ({ user: { id: 'u-1', role: currentRole } }),
}))

vi.mock('@/features/season/api', () => ({
  useSeasons: () => ({ data: currentSeasons }),
}))

vi.mock('@/features/season/season-context', () => ({
  useSeasonContext: () => ({ seasonId: currentSeasonId }),
}))

function renderBanner() {
  return render(
    <MemoryRouter>
      <SeasonCloseoutBanner />
    </MemoryRouter>,
  )
}

describe('SeasonCloseoutBanner', () => {
  it('mùa READY hiện checklist việc thu dọn của Ban hành giáo', () => {
    currentRole = 'COMMUNITY'
    currentSeasons = [{ id: 'season-1', year: 2025, name: 'Mùa Giáng sinh 2025', status: 'READY' }]
    renderBanner()

    expect(screen.getByText(/thu dọn & kết mùa/i)).toBeTruthy()
    expect(screen.getByText('Công bố quyết toán chi thu')).toBeTruthy()
    expect(screen.queryByText(/Ký tất toán/i)).toBeNull()
  })

  it('mùa COMPLETED chưa ký tất toán chỉ nhắc bước ký tất toán & lưu trữ', () => {
    currentRole = 'COMMUNITY'
    currentSeasons = [
      { id: 'season-1', year: 2025, name: 'Mùa Giáng sinh 2025', status: 'COMPLETED', settledAt: null },
    ]
    renderBanner()

    expect(screen.getByText(/còn ký tất toán và lưu trữ mùa/i)).toBeTruthy()
    expect(screen.getByText('Ký tất toán và lưu trữ mùa')).toBeTruthy()
    // Không còn liệt kê lại việc đã làm xong.
    expect(screen.queryByText('Duyệt kiểm kê kho tổng cuối mùa')).toBeNull()
  })

  it('mùa đã ký tất toán hoặc đã lưu trữ thì không hiện cảnh báo', () => {
    currentRole = 'COMMUNITY'
    currentSeasons = [
      {
        id: 'season-1',
        year: 2025,
        name: 'Mùa Giáng sinh 2025',
        status: 'COMPLETED',
        settledAt: '2026-01-31T02:00:00Z',
      },
    ]
    const { container } = renderBanner()
    expect(container.textContent).toBe('')

    currentSeasons = [{ id: 'season-1', year: 2025, name: 'Mùa Giáng sinh 2025', status: 'ARCHIVED' }]
    const archived = renderBanner()
    expect(archived.container.textContent).toBe('')
  })

  it('mùa READY còn xa hạn giáo xứ thì KHÔNG hiện cảnh báo dọn & kết mùa', () => {
    currentRole = 'COMMUNITY'
    currentSeasons = [
      { id: 'season-1', year: 2026, name: 'Mùa Giáng sinh 2026', status: 'READY', endDate: isoDate(30) },
    ]
    const { container } = renderBanner()
    expect(container.textContent).toBe('')
  })

  it('mùa READY còn ≤ 14 ngày tới hạn thì hiện cảnh báo', () => {
    currentRole = 'COMMUNITY'
    currentSeasons = [
      { id: 'season-1', year: 2026, name: 'Mùa Giáng sinh 2026', status: 'READY', endDate: isoDate(7) },
    ]
    renderBanner()
    expect(screen.getByText(/thu dọn & kết mùa/i)).toBeTruthy()
  })

  it('mùa READY đã quá hạn giáo xứ vẫn hiện cảnh báo', () => {
    currentRole = 'COMMUNITY'
    currentSeasons = [
      { id: 'season-1', year: 2026, name: 'Mùa Giáng sinh 2026', status: 'READY', endDate: isoDate(-3) },
    ]
    renderBanner()
    expect(screen.getByText(/thu dọn & kết mùa/i)).toBeTruthy()
  })

  it('Trưởng khu thấy thông báo ký tất toán nhưng không có link thao tác', () => {
    currentRole = 'LEADER'
    currentSeasons = [
      { id: 'season-1', year: 2025, name: 'Mùa Giáng sinh 2025', status: 'COMPLETED', settledAt: null },
    ]
    renderBanner()

    expect(screen.getByText(/còn ký tất toán và lưu trữ mùa/i)).toBeTruthy()
    expect(screen.queryByText('Ký tất toán và lưu trữ mùa')).toBeNull()
  })
})
