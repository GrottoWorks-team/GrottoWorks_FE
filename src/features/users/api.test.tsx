import { beforeEach, expect, it, vi } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import type { User } from '@/types'
import { api, apiPaged } from '@/lib/api'
import { useUsers } from './api'
let user: Pick<User, 'id' | 'role' | 'parishId' | 'communityId'> | null
vi.mock('@/lib/auth', async () => ({ useAuth: () => ({ user }), normalizeRole: (await import('@/lib/roleMapping')).normalizeRole }))
vi.mock('@/lib/api', () => ({ api: vi.fn(), apiPaged: vi.fn() }))
let client: QueryClient
function wrapper({ children }: { children: ReactNode }) { return <QueryClientProvider client={client}>{children}</QueryClientProvider> }
const row = (id: string) => ({ id, displayName: id, email: id + '@example.com', status: 'ACTIVE', role: 'MO', communityId: 'a', version: 5 })
beforeEach(() => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  user = { id: 'manager', role: 'COMMUNITY', parishId: 'p', communityId: 'a' }
  vi.clearAllMocks(); vi.mocked(apiPaged).mockResolvedValue({ data: [], page: { page: 1, size: 100, totalItems: 0, totalPages: 1 } })
})
it.each([['ADMIN', 'admin/users'], ['PARISH', 'personnel'], ['COMMUNITY', 'personnel'], ['LEADER', 'users'], ['MO', 'users']] as const)('%s uses its authorized endpoint', async (role, endpoint) => {
  user = { ...user!, role }
  const { result } = renderHook(() => useUsers({ withSkills: false }), { wrapper })
  await waitFor(() => expect(result.current.isSuccess).toBe(true))
  expect(apiPaged).toHaveBeenCalledWith(`/api/v1/${endpoint}?size=100&page=1`)
})
it('loads every page while preserving status, unit and version for assignment', async () => {
  vi.mocked(apiPaged).mockResolvedValueOnce({ data: [row('first')], page: { page: 1, size: 100, totalItems: 2, totalPages: 2 } }).mockResolvedValueOnce({ data: [row('second')], page: { page: 2, size: 100, totalItems: 2, totalPages: 2 } })
  const { result } = renderHook(() => useUsers({ withSkills: false }), { wrapper })
  await waitFor(() => expect(result.current.data).toHaveLength(2))
  expect(apiPaged).toHaveBeenNthCalledWith(2, '/api/v1/personnel?size=100&page=2')
  expect(result.current.data![0]).toMatchObject({ role: 'MO', status: 'ACTIVE', parishId: 'p', communityId: 'a', version: 5 })
})
it('PARISH rich lookup keeps skill labels from users while managed lists use personnel', async () => {
  user = { ...user!, role: 'PARISH', communityId: undefined }
  vi.mocked(api).mockResolvedValue([{ id: 'skill', name: 'Electrical' }])
  vi.mocked(apiPaged).mockResolvedValue({ data: [{ ...row('volunteer'), role: 'VOLUNTEER', skillIds: ['skill'] }], page: { page: 1, size: 100, totalItems: 1, totalPages: 1 } })
  const { result } = renderHook(() => useUsers({ withSkills: true }), { wrapper })
  await waitFor(() => expect(result.current.isSuccess).toBe(true))
  expect(apiPaged).toHaveBeenCalledWith('/api/v1/users?size=100&page=1')
  expect(result.current.data![0].skills).toEqual(['Electrical'])
})
it('does not fall back to admin after a personnel authorization failure', async () => {
  vi.mocked(apiPaged).mockRejectedValueOnce(new Error('forbidden'))
  const { result } = renderHook(() => useUsers({ withSkills: false }), { wrapper })
  await waitFor(() => expect(result.current.isError).toBe(true))
  expect(apiPaged).toHaveBeenCalledTimes(1)
})
it('does not fetch personnel before session restoration or for mobile-only volunteers', () => {
  user = null
  const { rerender } = renderHook(() => useUsers({ withSkills: false }), { wrapper })
  expect(apiPaged).not.toHaveBeenCalled()
  user = { id: 'v', role: 'VOLUNTEER' }; rerender()
  expect(apiPaged).not.toHaveBeenCalled()
})
it('separates cached personnel after the current community changes', async () => {
  vi.mocked(apiPaged).mockResolvedValue({ data: [row('a-user')], page: { page: 1, size: 100, totalItems: 1, totalPages: 1 } })
  const { result, rerender } = renderHook(() => useUsers({ withSkills: false }), { wrapper })
  await waitFor(() => expect(result.current.data?.[0]?.id).toBe('a-user'))
  vi.mocked(apiPaged).mockResolvedValue({ data: [row('b-user')], page: { page: 1, size: 100, totalItems: 1, totalPages: 1 } })
  user = { ...user!, communityId: 'b' }; rerender()
  await waitFor(() => expect(result.current.data?.[0]?.id).toBe('b-user'))
  expect(apiPaged).toHaveBeenCalledTimes(2)
})
