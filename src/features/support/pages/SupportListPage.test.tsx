// 07/12/2026 — danh sách yêu cầu hỗ trợ phải lọc theo mùa đang chọn.
// Trước đây SupportListPage gọi useSupportRequests() trơn nên hiện cả yêu cầu 2022–2024.
import { render } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@/components/ui/toast'
import SupportListPage from './SupportListPage'
import { useSupportRequests } from '../api'

vi.mock('../api', () => ({
  useSupportRequests: vi.fn(() => ({ data: [], isPending: false })),
  useSupportSummary: vi.fn(() => ({ data: undefined })),
  useSupportResponses: vi.fn(() => ({ data: [] })),
  usePublishSupportRequest: vi.fn(() => ({ mutateAsync: vi.fn() })),
  useCloseSupportRequest: vi.fn(() => ({ mutateAsync: vi.fn() })),
  useFulfillSupportRequest: vi.fn(() => ({ mutateAsync: vi.fn() })),
  useApproveSupportMember: vi.fn(() => ({ mutateAsync: vi.fn() })),
  useRejectSupportMember: vi.fn(() => ({ mutateAsync: vi.fn() })),
  useApproveSupportMaterial: vi.fn(() => ({ mutateAsync: vi.fn() })),
  useRejectSupportMaterial: vi.fn(() => ({ mutateAsync: vi.fn() })),
  useApproveSupportMaterialSource: vi.fn(() => ({ mutateAsync: vi.fn() })),
  usePendingSourceOffers: vi.fn(() => ({ data: [] })),
  useRespondMaterialSupport: vi.fn(() => ({ mutateAsync: vi.fn() })),
  useCreateSupportRequest: vi.fn(() => ({ mutateAsync: vi.fn(), isPending: false })),
}))

vi.mock('@/lib/auth', () => ({
  useAuth: () => ({ user: { id: 'u-leader', role: 'LEADER' } }),
}))

vi.mock('@/features/areas/api', () => ({
  useScopedAreas: () => ({ data: [] }),
}))

vi.mock('@/features/materials/api', () => ({
  useMaterials: () => ({ data: [] }),
  useInventory: () => ({ data: undefined }),
  useWorkAreaRequirements: () => ({ data: [] }),
}))

vi.mock('@/features/season/season-context', () => ({
  useSeasonContext: () => ({ seasonId: 'season-2025' }),
  useSeasonLocked: () => false,
}))

describe('SupportListPage — lọc theo mùa', () => {
  it('gọi useSupportRequests kèm seasonId đang chọn (không lấy cả mùa trước)', () => {
    render(
      <ToastProvider>
        <SupportListPage />
      </ToastProvider>,
    )

    expect(useSupportRequests).toHaveBeenCalledWith({ seasonId: 'season-2025' })
  })
})
