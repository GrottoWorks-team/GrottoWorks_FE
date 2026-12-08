// 07/12/2026 — trang "Nhận vật tư hỗ trợ" phải lọc yêu cầu theo mùa đang chọn.
import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@/components/ui/toast'
import MaterialReceiptsPage from './MaterialReceiptsPage'
import { useSupportRequests } from '../api'

vi.mock('../api', () => ({
  useSupportRequests: vi.fn(() => ({ data: [], isPending: false })),
  useConfirmSupportMaterialReceipt: vi.fn(() => ({ mutateAsync: vi.fn(), isPending: false })),
  useReconcileSupportMaterialReceipt: vi.fn(() => ({ mutateAsync: vi.fn() })),
  useSupportTransfer: vi.fn(() => ({ data: undefined, isPending: false })),
}))

vi.mock('@/features/materials/api', () => ({
  useMaterials: () => ({ data: [] }),
}))

vi.mock('@/features/areas/api', () => ({
  useAreas: () => ({ data: [] }),
}))

vi.mock('@/features/communities/api', () => ({
  useCommunities: () => ({ data: [] }),
}))

vi.mock('@/features/season/season-context', () => ({
  useSeasonContext: () => ({ seasonId: 'season-2025' }),
}))

describe('MaterialReceiptsPage — lọc theo mùa', () => {
  it('gọi useSupportRequests kèm seasonId đang chọn', () => {
    render(
      <ToastProvider>
        <MaterialReceiptsPage />
      </ToastProvider>,
    )

    expect(useSupportRequests).toHaveBeenCalledWith({ size: 100, seasonId: 'season-2025' })
    expect(screen.getByText(/Không có vật tư hỗ trợ nào chờ nhận/i)).toBeTruthy()
  })
})
