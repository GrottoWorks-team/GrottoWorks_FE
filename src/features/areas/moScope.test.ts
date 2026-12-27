import { renderHook, waitFor, act } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createElement, type ReactNode } from 'react'
import { describe, it, expect, vi } from 'vitest'
import { useMyOfficerAreas, useSeasonAreas } from './api'
const state = vi.hoisted(() => ({ user: { id: 'mo-1', role: 'MO', parishId: 'p' } }))
vi.mock('@/lib/auth', () => ({ useAuth: () => ({ user: state.user }) }))
vi.mock('@/features/season/api', () => ({ useSeasons: () => ({ data: [{ id: 's' }] }) }))
vi.mock('@/features/season/season-context', () => ({ useSeasonContext: () => ({ seasonId: 's', isPending: false }) }))
vi.mock('@/lib/api', () => ({ api: vi.fn() }))
import { api } from '@/lib/api'
const rows = [
  { id: 'a', name: 'Own A', materialOfficerId: 'mo-1' },
  { id: 'b', name: 'Own B', materialOfficerId: 'mo-1' },
  { id: 'other', name: 'Other', materialOfficerId: 'mo-2' },
  { id: 'none', name: 'Unassigned', materialOfficerId: null },
]
function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  const wrapper = ({ children }: { children: ReactNode }) => createElement(QueryClientProvider, { client }, children)
  return { client, wrapper }
}
describe('MO area assignment scope', () => {
  it('excludes other and unassigned areas and refreshes after reassignment', async () => {
    state.user = { id: 'mo-1', role: 'MO', parishId: 'p' }
    vi.mocked(api).mockResolvedValue(rows)
    const { client, wrapper } = setup()
    const { result, unmount } = renderHook(() => useMyOfficerAreas(), { wrapper })
    await waitFor(() => expect(result.current.data.map(a => a.id)).toEqual(['a', 'b']))
    vi.mocked(api).mockResolvedValue(rows.map(a => a.id === 'a' ? { ...a, materialOfficerId: 'mo-2' } : a))
    await act(async () => { await client.invalidateQueries({ queryKey: ['areas'] }) })
    await waitFor(() => expect(result.current.data.map(a => a.id)).toEqual(['b']))
    unmount(); client.clear()
  })
  it('does not apply MO assignment filtering to parish users', async () => {
    state.user = { id: 'parish', role: 'PARISH', parishId: 'p' }
    vi.mocked(api).mockResolvedValue(rows)
    const { client, wrapper } = setup()
    const { result, unmount } = renderHook(() => useSeasonAreas('s'), { wrapper })
    await waitFor(() => expect(result.current.data).toHaveLength(4))
    unmount(); client.clear()
  })
})
