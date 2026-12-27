import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderHook, act, waitFor, render, screen, fireEvent } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import type { User } from '@/types'
import { api, apiPaged } from '@/lib/api'
import { useParishInventory, useCreateParishDistribution, useConfirmParishDistribution, useParishPurchases, useParishMaterialHistory, useAdjustParishInventory, useCancelParishDistribution } from './api'
import { useCreateParishReturn, useConfirmParishReturn, useCancelParishReturn } from './returnsApi'
import { useWarehouseScope, warehouseScope, withWarehouseScope } from './scope'
import { useSupplementCandidates } from './api'

let user: User
vi.mock('@/lib/auth', () => ({ useAuth: () => ({ user }) }))
vi.mock('@/features/communities/api', () => ({ useCommunities: () => ({ data: [{ id: 'a', name: 'Community A' }] }) }))
vi.mock('@/lib/api', () => ({ api: vi.fn(), apiPaged: vi.fn() }))
function wrapper({ children }: { children: ReactNode }) { return <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{children}</QueryClientProvider> }
beforeEach(() => {
  user = { id: 'u', role: 'COMMUNITY', parishId: 'p', communityId: 'a', name: '', email: '', skills: [], points: 0, avatarHue: 0 }
  vi.clearAllMocks()
  vi.mocked(api).mockResolvedValue({})
  vi.mocked(apiPaged).mockResolvedValue({ data: [], page: { page: 1, size: 100, totalItems: 0, totalPages: 1 } })
})
describe('community warehouse routing', () => {
  it('loads scoped supplement candidates without general purchase access and preserves remaining quantities', async () => {
    vi.mocked(api).mockResolvedValue([{ id: 'r', status: 'APPROVED', items: [{ materialId: 'm', requestedQuantity: 10, remainingQuantity: 3 }] }])
    const { result } = renderHook(() => useSupplementCandidates('w'), { wrapper })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(api).toHaveBeenCalledWith('/api/v1/community-distributions/supplement-candidates?workAreaId=w')
    expect(result.current.data?.[0].items[0].remainingQuantity).toBe(3)
    expect(vi.mocked(api).mock.calls.some(([url]) => url.includes('/purchase-requests'))).toBe(false)
  })
  it('scopes inventory and blocks purchase history for community warehouses', async () => {
    const { result } = renderHook(() => ({ inventory: useParishInventory({ seasonId: 's' }), purchases: useParishPurchases('s') }), { wrapper })
    await waitFor(() => expect(result.current.inventory.isSuccess).toBe(true))
    expect(apiPaged).toHaveBeenCalledWith(expect.stringContaining('/api/v1/community-inventory?communityId=a&seasonId=s'))
    expect(api).not.toHaveBeenCalled()
  })
  it('uses community endpoints for issuing, MO receiving and returning, and coordinator receiving returns', async () => {
    const { result } = renderHook(() => ({ issue: useCreateParishDistribution(), receive: useConfirmParishDistribution(), sendBack: useCreateParishReturn(), acceptBack: useConfirmParishReturn() }), { wrapper })
    await act(async () => { await result.current.issue.mutateAsync({ seasonId: 's', targetWorkAreaId: 'w', items: [{ materialId: 'm', quantity: 2 }] }) })
    expect(api).toHaveBeenLastCalledWith('/api/v1/community-distributions', expect.objectContaining({ method: 'POST' }))
    user = { ...user, role: 'MO' }
    await act(async () => { await result.current.receive.mutateAsync({ distributionId: 'd', version: 3, items: [{ itemId: 'i', usableQuantity: 1, unusableQuantity: 1 }] }) })
    expect(api).toHaveBeenLastCalledWith('/api/v1/community-distributions/d/confirm-receipt', expect.objectContaining({ headers: { 'If-Match': '"3"' } }))
    await act(async () => { await result.current.sendBack.mutateAsync({ seasonId: 's', sourceWorkAreaId: 'w', items: [{ materialId: 'm', quantity: 1 }] }) })
    expect(api).toHaveBeenLastCalledWith('/api/v1/community-returns', expect.anything())
    user = { ...user, role: 'COMMUNITY' }
    await act(async () => { await result.current.acceptBack.mutateAsync({ parishReturnId: 'r', version: 4, items: [{ itemId: 'i', usableQuantity: 1, unusableQuantity: 0 }] }) })
    expect(api).toHaveBeenLastCalledWith('/api/v1/community-returns/r/confirm-receipt', expect.anything())
  })
  it('PARISH community selection changes endpoint/cache scope and remains read only', async () => {
    user = { ...user, role: 'PARISH', communityId: undefined }
    vi.mocked(api).mockResolvedValue({ name: 'Giáo xứ Thánh Tâm' })
    function Page() { const scope = useWarehouseScope(); useParishInventory({ seasonId: 's' }); return <span>{scope.prefix}:{scope.name}</span> }
    const PageWithScope = withWarehouseScope(Page)
    render(<PageWithScope />, { wrapper })
    await waitFor(() => expect(apiPaged).toHaveBeenCalledWith(expect.stringContaining('/api/v1/parish-inventory?')))
    expect(await screen.findByText('parish:Giáo xứ Thánh Tâm')).toBeDefined()
    expect(screen.getByRole('option', { name: 'Giáo xứ Thánh Tâm' })).toBeDefined()
    expect(screen.getByRole('option', { name: 'Community A' })).toBeDefined()
    fireEvent.change(screen.getByLabelText('Kho đang xem'), { target: { value: 'a' } })
    await waitFor(() => expect(apiPaged).toHaveBeenCalledWith(expect.stringContaining('/api/v1/community-inventory?communityId=a')))
    expect(await screen.findByText('community:Community A')).toBeDefined()
    expect(warehouseScope(user, 'a').writable).toBe(false)
    expect(warehouseScope(user).writable).toBe(true)
  })
  it('MO parish unit stays on parish endpoints', () => expect(warehouseScope({ ...user, role: 'MO', communityId: undefined }).prefix).toBe('parish'))
  it('a malformed coordinator scope never falls back to the parish warehouse', () => {
    const scope = warehouseScope({ ...user, communityId: undefined })
    expect(scope.prefix).toBe('community')
    expect(scope.writable).toBe(false)
  })
  it('routes history, adjustment and cancellation through the same community scope', async () => {
    const { result } = renderHook(() => ({ history: useParishMaterialHistory({ seasonId: 's', materialId: 'm' }), adjust: useAdjustParishInventory(), cancelIssue: useCancelParishDistribution(), cancelReturn: useCancelParishReturn() }), { wrapper })
    await waitFor(() => expect(result.current.history.isSuccess).toBe(true))
    expect(api).toHaveBeenCalledWith(expect.stringContaining('/api/v1/community-inventory/history?communityId=a&seasonId=s'))
    await act(async () => { await result.current.adjust.mutateAsync({ seasonId: 's', materialId: 'm', type: 'LOST', quantity: 1, reason: 'Lost' }) })
    expect(api).toHaveBeenCalledWith('/api/v1/community-inventory-adjustments', expect.anything())
    await act(async () => { await result.current.cancelIssue.mutateAsync({ distributionId: 'd', version: 2, reason: 'Cancelled' }) })
    expect(api).toHaveBeenCalledWith('/api/v1/community-distributions/d/cancel', expect.objectContaining({ headers: { 'If-Match': '"2"' } }))
    await act(async () => { await result.current.cancelReturn.mutateAsync({ parishReturnId: 'r', version: 3, reason: 'Cancelled' }) })
    expect(api).toHaveBeenCalledWith('/api/v1/community-returns/r/cancel', expect.objectContaining({ headers: { 'If-Match': '"3"' } }))
  })
})
