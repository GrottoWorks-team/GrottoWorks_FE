import { beforeEach, expect, it, vi } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import ChecklistPage from './ChecklistPage'
const create = vi.hoisted(() => vi.fn().mockResolvedValue({}))
const taskLookup = vi.hoisted(() => vi.fn(() => ({ data: [] })))
let seasonStatus = 'PLANNING'
let checkStatus: string | undefined
beforeEach(() => { seasonStatus = 'PLANNING'; checkStatus = undefined })
vi.mock('@/features/season/api', () => ({ useSeasons: () => ({ data: [{ id: 's', status: seasonStatus }] }) }))
vi.mock('@/lib/auth', () => ({ useAuth: () => ({ user: { id: 'c', role: 'COMMUNITY', communityId: 'a', parishId: 'p' } }) }))
vi.mock('@/components/ui/toast', () => ({ useToast: () => vi.fn() }))
vi.mock('@/features/areas/api', () => ({ useScopedAreas: () => ({ data: [
  { id: 'own', name: 'Own area', communityId: 'a', seasonId: 's' },
  { id: 'other', name: 'Other area', communityId: 'b', seasonId: 's' },
  { id: 'parish', name: 'Parish area', seasonId: 's' },
] }) }))
vi.mock('@/features/tasks/api', () => ({ useTasks: taskLookup }))
vi.mock('../api', () => ({
  useSeasonReadiness: () => ({ data: { areas: checkStatus ? [{ workAreaId: 'own', readinessCheckId: 'check' }] : [] }, isPending: false }),
  useReadinessCheck: () => ({ data: checkStatus ? { id: 'check', name: 'Check', status: checkStatus, version: 1, items: [] } : undefined, isPending: false }),
  useCreateReadinessCheck: () => ({ mutateAsync: create }),
  useRecordReadinessResult: () => ({}), useRecheckReadinessItem: () => ({}),
  useConfirmReadiness: () => ({}), useSubmitReadiness: () => ({}), useReopenReadiness: () => ({}),
  useAttachReadinessEvidence: () => ({}), useLinkCorrectiveTask: () => ({}),
}))
it('COMMUNITY can configure its checklist without inheriting Leader task or evidence actions', async () => {
  seasonStatus = 'PLANNING'
  render(<ChecklistPage />)
  expect(screen.getByRole('option', { name: 'Own area' })).toBeTruthy()
  expect(screen.queryByRole('option', { name: 'Other area' })).toBeNull()
  expect(screen.queryByRole('option', { name: 'Parish area' })).toBeNull()
  expect(taskLookup).toHaveBeenCalledWith(undefined)
  const createButton = screen.getAllByRole('button').find(button => button.textContent?.includes('Tạo phiếu'))
  expect(createButton).toBeTruthy()
  fireEvent.click(createButton!)
  await waitFor(() => expect(screen.getByRole('dialog')).toBeTruthy())
})
it('does not offer checklist creation once the season is active', () => {
  seasonStatus = 'ACTIVE'
  render(<ChecklistPage />)
  expect(screen.getAllByRole('button').some(button => button.textContent?.includes('Tạo phiếu'))).toBe(false)
})
it('does not confirm a reopened checklist before the Leader submits it again', () => {
  checkStatus = 'REOPENED'
  render(<ChecklistPage />)
  expect(screen.queryByRole('button', { name: /Duyệt khu vực sẵn sàng/ })).toBeNull()
  expect(screen.getAllByText('Đã mở lại').length).toBeGreaterThan(0)
})
