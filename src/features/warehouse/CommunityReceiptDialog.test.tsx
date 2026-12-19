import { beforeEach, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { CommunityReceiptDialog } from './CommunityReceiptDialog'

vi.mock('@/lib/api', () => ({ api: vi.fn() }))
vi.mock('@/components/ui/toast', () => ({ useToast: () => vi.fn() }))
vi.mock('@/features/materials/api', () => ({ useMaterialCatalog: () => ({ data: { data: [
  { id: 'm', name: 'Material', unit: 'm', status: 'ACTIVE' },
  { id: 'old', name: 'Inactive', unit: 'm', status: 'INACTIVE' },
] } }) }))
beforeEach(() => { vi.clearAllMocks(); vi.mocked(api).mockResolvedValue({}) })
it('records physical community stock without invoking purchase or finance endpoints', async () => {
  const close = vi.fn()
  render(<QueryClientProvider client={new QueryClient()}><CommunityReceiptDialog seasonId="s" onClose={close} /></QueryClientProvider>)
  expect(screen.queryByRole('option', { name: 'Inactive (m)' })).toBeNull()
  fireEvent.change(screen.getByLabelText('Vật tư'), { target: { value: 'm' } })
  fireEvent.change(screen.getByLabelText('Số lượng thực nhận'), { target: { value: '7' } })
  fireEvent.click(screen.getByRole('button', { name: 'Lưu' }))
  await waitFor(() => expect(close).toHaveBeenCalledOnce())
  expect(api).toHaveBeenCalledOnce()
  expect(api).toHaveBeenCalledWith('/api/v1/community-inventory/receipts', expect.objectContaining({ method: 'POST' }))
  expect(JSON.parse(vi.mocked(api).mock.calls[0][1]!.body as string)).toMatchObject({ seasonId: 's', materialId: 'm', quantity: 7 })
})
