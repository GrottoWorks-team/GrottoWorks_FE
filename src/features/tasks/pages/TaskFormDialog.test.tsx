import { expect, test, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ToastProvider } from '@/components/ui/toast'
import { TaskFormDialog } from './TaskFormDialog'

vi.mock('@/features/areas/api', () => ({
  useAreas: () => ({ data: [{ id: 'a1', name: 'Hang đá Bê-lem' }], isPending: false }),
  useScopedAreas: () => ({ data: [{ id: 'a1', seasonId: 'season1', name: 'Hang đá Bê-lem' }], isPending: false }),
  useSeasons: () => ({ data: [{ id: 'season1', year: 2026, startDate: '2026-10-01', endDate: '2027-01-15' }] }),
}))

vi.mock('@/features/materials/api', () => ({
  useMaterials: () => ({ data: [], isPending: false }),
}))

vi.mock('../api', () => ({
  useSkillsCatalog: () => ({
    data: [
      { id: 's1', code: 'DIEN', name: 'Điện', status: 'ACTIVE' },
      { id: 's2', code: 'MOC', name: 'Mộc', status: 'ACTIVE' },
    ],
    isPending: false,
  }),
  useCreateTask: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useUpdateTask: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useReplaceTaskSkills: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useReplaceTaskMaterials: () => ({ mutateAsync: vi.fn(), isPending: false }),
}))

test('submit thiếu title → hiện lỗi zod "Vui lòng nhập tên việc"', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <TaskFormDialog onClose={() => {}} />
      </ToastProvider>
    </QueryClientProvider>,
  )
  fireEvent.submit(document.getElementById('task-form')!)
  expect(await screen.findByText('Vui lòng nhập tên việc')).toBeDefined()
})

test('TaskFormDialog có ô chọn priority và datetime-local startAt', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <TaskFormDialog onClose={() => {}} />
      </ToastProvider>
    </QueryClientProvider>,
  )

  const prioritySelect = screen.getByLabelText(/Mức độ ưu tiên|Priority/i) as HTMLSelectElement
  expect(prioritySelect).toBeDefined()
  expect(prioritySelect.value).toBe('MEDIUM')

  const startAtInput = screen.getByLabelText(/Thời gian bắt đầu|Start time/i) as HTMLInputElement
  expect(startAtInput).toBeDefined()
  expect(startAtInput.type).toBe('datetime-local')
  expect(startAtInput.value).toBeTruthy()
})

test('bấm nền ngoài giữ thông tin nhiệm vụ và lưu thành công vẫn đóng', async () => {
  const onClose = vi.fn()
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <ToastProvider><TaskFormDialog onClose={onClose} /></ToastProvider>
    </QueryClientProvider>,
  )
  const title = document.getElementById('task-title') as HTMLInputElement
  fireEvent.change(title, { target: { value: 'Dựng khung hang đá' } })
  fireEvent.change(document.getElementById('task-criteria')!, { target: { value: 'Khung đã được kiểm tra chắc chắn' } })
  fireEvent.change(document.getElementById('task-area')!, { target: { value: 'a1' } })
  fireEvent.change(document.getElementById('task-due')!, { target: { value: '2027-01-10' } })
  fireEvent.change(document.getElementById('task-start')!, { target: { value: '2026-12-23T10:00' } })
  fireEvent.click(screen.getByRole('checkbox', { name: /Điện/ }))
  fireEvent.click(screen.getByRole('dialog'))
  expect(onClose).not.toHaveBeenCalled()
  expect(title.value).toBe('Dựng khung hang đá')
  expect((screen.getByRole('checkbox', { name: /Điện/ }) as HTMLInputElement).checked).toBe(true)
  fireEvent.submit(document.getElementById('task-form')!)
  await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1))
})

test.each([
  ['2026-09-30T10:00', 'Ngày bắt đầu không được trước ngày bắt đầu mùa'],
  ['2026-12-24T00:00', 'Ngày bắt đầu phải trước 24/12 của năm bắt đầu mùa'],
])('task chặn ngày bắt đầu %s', async (startAt, message) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const onClose = vi.fn()
  render(<QueryClientProvider client={client}><ToastProvider><TaskFormDialog onClose={onClose} /></ToastProvider></QueryClientProvider>)
  fireEvent.change(document.getElementById('task-title')!, { target: { value: 'Kiểm tra lịch task' } })
  fireEvent.change(document.getElementById('task-criteria')!, { target: { value: 'Hoàn thành đúng yêu cầu đã giao' } })
  fireEvent.change(document.getElementById('task-area')!, { target: { value: 'a1' } })
  fireEvent.change(document.getElementById('task-due')!, { target: { value: '2027-01-10' } })
  fireEvent.change(document.getElementById('task-start')!, { target: { value: startAt } })
  fireEvent.submit(document.getElementById('task-form')!)
  expect(await screen.findByText(message)).toBeTruthy()
  expect(onClose).not.toHaveBeenCalled()
})
