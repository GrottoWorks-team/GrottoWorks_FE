import { beforeEach, expect, it, vi } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import ChecklistPage from './ChecklistPage'
const create = vi.hoisted(() => vi.fn().mockResolvedValue({}))
const replaceItems = vi.hoisted(() => vi.fn().mockResolvedValue({}))
const linkCorrective = vi.hoisted(() => vi.fn().mockResolvedValue({}))
const taskLookup = vi.hoisted(() => vi.fn((_areaId?: string) => ({ data: [] as { id: string; title: string; taskType: string; backendStatus: string }[] })))
let seasonStatus = 'PLANNING'
let checkStatus: string | undefined
let checkItems: { id: string; name: string; mandatory: boolean; status: string; evidenceFileIds: string[] }[] = []
beforeEach(() => { seasonStatus = 'PLANNING'; checkStatus = undefined; checkItems = [] })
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
  useReadinessCheck: () => ({ data: checkStatus ? { id: 'check', name: 'Check', status: checkStatus, version: 1, items: checkItems } : undefined, isPending: false }),
  useCreateReadinessCheck: () => ({ mutateAsync: create }),
  useReplaceReadinessItems: () => ({ mutateAsync: replaceItems, isPending: false }),
  useRecordReadinessResult: () => ({}), useRecheckReadinessItem: () => ({}),
  useConfirmReadiness: () => ({}), useSubmitReadiness: () => ({}), useReopenReadiness: () => ({}),
  useAttachReadinessEvidence: () => ({}), useLinkCorrectiveTask: () => ({ mutateAsync: linkCorrective, isPending: false }),
}))
it('COMMUNITY can configure its checklist without inheriting Leader task or evidence actions', async () => {
  seasonStatus = 'PLANNING'
  render(<ChecklistPage />)
  expect(screen.getByRole('option', { name: 'Own area' })).toBeTruthy()
  expect(screen.queryByRole('option', { name: 'Other area' })).toBeNull()
  expect(screen.queryByRole('option', { name: 'Parish area' })).toBeNull()
  // COMMUNITY chỉ tải task của khu thuộc giáo họ mình (để gắn việc khắc phục đã có).
  expect(taskLookup).toHaveBeenCalledWith('own')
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
it('COMMUNITY edits criteria only while the checklist is PLANNING and saves the replaced list', async () => {
  checkStatus = 'PLANNING'
  checkItems = [{ id: 'i1', name: 'Lối đi an toàn', mandatory: true, status: 'PENDING', evidenceFileIds: [] }]
  render(<ChecklistPage />)
  fireEvent.click(screen.getByRole('button', { name: 'Sửa tiêu chí' }))
  const dialog = await screen.findByRole('dialog')
  const nameInput = dialog.querySelector('#edit-check-item-0') as HTMLInputElement
  expect(nameInput.value).toBe('Lối đi an toàn')
  fireEvent.change(nameInput, { target: { value: 'Lối đi & rào chắn' } })
  fireEvent.click(Array.from(dialog.querySelectorAll('button')).find(b => b.textContent === 'Lưu')!)
  await waitFor(() => expect(replaceItems).toHaveBeenCalledWith({
    checkId: 'check',
    version: 1,
    items: [{ name: 'Lối đi & rào chắn', mandatory: true }],
  }))
})
it('COMMUNITY links an existing corrective task on a failed item without creating one', async () => {
  checkStatus = 'NEEDS_CORRECTION'
  checkItems = [{ id: 'i1', name: 'Lối đi an toàn', mandatory: true, status: 'FAILED', evidenceFileIds: [] }]
  taskLookup.mockReturnValue({ data: [
    { id: 't1', title: 'Sửa lối đi', taskType: 'CORRECTIVE', backendStatus: 'NOT_STARTED' },
  ] })
  render(<ChecklistPage />)
  fireEvent.click(await screen.findByRole('button', { name: /Việc khắc phục/ }))
  const dialog = await screen.findByRole('dialog')
  const select = dialog.querySelector('#corrective-task') as HTMLSelectElement
  fireEvent.change(select, { target: { value: 't1' } })
  fireEvent.click(Array.from(dialog.querySelectorAll('button')).find(b => b.textContent === 'Lưu')!)
  await waitFor(() => expect(linkCorrective).toHaveBeenCalledWith({ checkId: 'check', itemId: 'i1', version: 1, taskId: 't1' }))
  expect(taskLookup).toHaveBeenCalledWith('own')
})
