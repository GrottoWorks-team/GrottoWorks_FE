// 07/12/2026 — bug "yêu cầu hỗ trợ hiện cả của các mùa trước".
// BE chỉ lọc khi có `seasonId`; test khoá lại: query string phải mang mùa đang chọn, và hook
// thực sự gọi `GET /support-requests` kèm tham số đó.
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createElement, type ReactNode } from 'react'
import { apiPaged } from '@/lib/api'
import { buildSupportRequestQuery, useSupportRequests } from './api'

vi.mock('@/lib/api', () => ({
  api: vi.fn(),
  apiPaged: vi.fn(),
}))

describe('support request query (lọc theo mùa)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('luôn có size và thêm seasonId khi đã chọn mùa', () => {
    expect(buildSupportRequestQuery()).toBe('size=100')
    expect(buildSupportRequestQuery({ seasonId: 'season-2025' })).toBe('size=100&seasonId=season-2025')
  })

  it('giữ đủ bộ lọc khu vực/loại/trạng thái, bỏ tham số rỗng', () => {
    const params = new URLSearchParams(
      buildSupportRequestQuery({
        seasonId: 'season-2025',
        workAreaId: 'area-1',
        supportType: 'MATERIAL',
        status: 'PUBLISHED',
        size: 50,
        enabled: true,
        refetchInterval: 5000,
      }),
    )

    expect(params.get('size')).toBe('50')
    expect(params.get('seasonId')).toBe('season-2025')
    expect(params.get('workAreaId')).toBe('area-1')
    expect(params.get('supportType')).toBe('MATERIAL')
    expect(params.get('status')).toBe('PUBLISHED')
    expect(params.get('enabled')).toBeNull()
    expect(params.get('refetchInterval')).toBeNull()
  })

  it('useSupportRequests gọi API kèm seasonId của mùa đang chọn', async () => {
    vi.mocked(apiPaged).mockResolvedValue({ data: [], page: null })
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(QueryClientProvider, { client }, children)

    const { result } = renderHook(() => useSupportRequests({ seasonId: 'season-2025' }), { wrapper })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(apiPaged).toHaveBeenCalledWith('/api/v1/support-requests?size=100&seasonId=season-2025')
  })
})
