import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeEach, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'
import { apiPaged } from '@/lib/api'
import { useParishDistributions } from './api'
import { useParishReturns } from './returnsApi'

const scope = vi.hoisted(() => ({ prefix: 'parish', communityId: null as string | null, key: ['test'] }))
vi.mock('./scope', () => ({ useWarehouseScope: () => scope }))
vi.mock('@/lib/api', () => ({ api: vi.fn(), apiPaged: vi.fn(async () => ({ data: [], page: {} })) }))
beforeEach(() => { vi.clearAllMocks(); scope.prefix = 'parish'; scope.communityId = null })
function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{children}</QueryClientProvider>
}
it('omits null community filter from parish distributions', async () => {
  const { result } = renderHook(() => useParishDistributions({ seasonId: 'season' }), { wrapper })
  await waitFor(() => expect(result.current.isSuccess).toBe(true))
  expect(apiPaged).toHaveBeenCalledWith('/api/v1/parish-distributions?seasonId=season')
})
it('preserves selected community for community distributions', async () => {
  scope.prefix = 'community'; scope.communityId = 'community-a'
  const { result } = renderHook(() => useParishDistributions({ seasonId: 'season' }), { wrapper })
  await waitFor(() => expect(result.current.isSuccess).toBe(true))
  expect(apiPaged).toHaveBeenCalledWith('/api/v1/community-distributions?communityId=community-a&seasonId=season')
})
it('loads parish returns without a null community filter', async () => {
  const { result } = renderHook(() => useParishReturns({ seasonId: 'season', status: 'IN_TRANSIT', page: 1, size: 15 }), { wrapper })
  await waitFor(() => expect(result.current.isSuccess).toBe(true))
  expect(apiPaged).toHaveBeenCalledWith('/api/v1/parish-returns?seasonId=season&status=IN_TRANSIT&page=1&size=15')
})
it('keeps the community filter when loading community returns', async () => {
  scope.prefix = 'community'; scope.communityId = 'community-a'
  const { result } = renderHook(() => useParishReturns({ seasonId: 'season' }), { wrapper })
  await waitFor(() => expect(result.current.isSuccess).toBe(true))
  expect(apiPaged).toHaveBeenCalledWith('/api/v1/community-returns?communityId=community-a&seasonId=season')
})
