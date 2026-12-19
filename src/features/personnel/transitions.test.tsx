import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { api } from '@/lib/api'
import { useSavePersonnel } from './api'
import { useUpdateArea } from '@/features/areas/api'
import { useAssignUserRole, useUpdateUser } from '@/features/parish/api'

vi.mock('@/lib/api', () => ({ api: vi.fn(), apiPaged: vi.fn() }))
vi.mock('@/lib/auth', () => ({ useAuth: () => ({ user: { id: 'manager', role: 'COMMUNITY', parishId: 'p', communityId: 'a' } }), normalizeRole: (r: string) => r }))
let client: QueryClient
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
beforeEach(() => { client = new QueryClient({ defaultOptions: { mutations: { retry: false } } }); vi.clearAllMocks(); vi.mocked(api).mockResolvedValue({ version: 12 }) })
describe('personnel and area transitions', () => {
  it('creates personnel without password or selectable ownership', async () => {
    const { result } = renderHook(useSavePersonnel, { wrapper })
    await act(async () => { await result.current.mutateAsync({ displayName: 'New', email: 'new@example.com', role: 'MO' }) })
    expect(api).toHaveBeenCalledWith('/api/v1/personnel', { method: 'POST', body: JSON.stringify({ displayName: 'New', email: 'new@example.com', role: 'MO' }) })
  })
  it('edits profile then changes role using the returned version and never patches login email', async () => {
    const { result } = renderHook(useSavePersonnel, { wrapper })
    await act(async () => { await result.current.mutateAsync({ id: 'u', version: 11, originalRole: 'VOLUNTEER', displayName: 'User', email: 'ignored@example.com', role: 'LEADER' }) })
    expect(api).toHaveBeenNthCalledWith(1, '/api/v1/personnel/u', expect.objectContaining({ body: '{"displayName":"User"}', headers: { 'If-Match': '"11"' } }))
    expect(api).toHaveBeenNthCalledWith(2, '/api/v1/personnel/u/role', expect.objectContaining({ body: '{"role":"LEADER"}', headers: { 'If-Match': '"12"' } }))
  })
  it('area edit never calls ownership transfer and refreshes data after partial failure', async () => {
    vi.mocked(api).mockResolvedValueOnce({ id: 'w', version: 2 }).mockRejectedValueOnce(new Error('assignee unavailable'))
    const refresh = vi.spyOn(client, 'invalidateQueries')
    const { result } = renderHook(useUpdateArea, { wrapper })
    await act(async () => {
      await expect(result.current.mutateAsync({ id: 'w', version: 1, name: 'Updated', communityId: 'a', leaderId: 'l' })).rejects.toThrow('assignee unavailable')
    })
    expect(api).toHaveBeenNthCalledWith(1, '/api/v1/work-areas/w', expect.objectContaining({ method: 'PATCH' }))
    expect(api).toHaveBeenNthCalledWith(2, '/api/v1/work-areas/w/leader', expect.objectContaining({ headers: { 'If-Match': '"2"' } }))
    expect(vi.mocked(api).mock.calls.some(([url]) => url.endsWith('/community'))).toBe(false)
    expect(refresh).toHaveBeenCalledWith({ queryKey: ['areas'] })
  })
  it('admin update preserves omitted membership and serializes explicit null when clearing it', async () => {
    const { result } = renderHook(useUpdateUser, { wrapper })
    await act(async () => { await result.current.mutateAsync({ id: 'u', displayName: 'User' }) })
    expect(api).toHaveBeenLastCalledWith('/api/v1/admin/users/u', expect.objectContaining({ body: '{"displayName":"User"}' }))
    await act(async () => { await result.current.mutateAsync({ id: 'u', communityId: null }) })
    expect(api).toHaveBeenLastCalledWith('/api/v1/admin/users/u', expect.objectContaining({ body: '{"communityId":null}' }))
  })
  it('admin role assignment sends the required community atomically', async () => {
    const { result } = renderHook(useAssignUserRole, { wrapper })
    await act(async () => { await result.current.mutateAsync({ id: 'u', version: 1, role: 'COMMUNITY', parishId: 'p', communityId: 'a' }) })
    expect(api).toHaveBeenLastCalledWith('/api/v1/admin/users/u/role', expect.objectContaining({ body: '{"role":"COMMUNITY","parishId":"p","communityId":"a","version":1}' }))
  })
})
