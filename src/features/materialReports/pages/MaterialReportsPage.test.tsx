// 08/12/2026: bảng "Báo cáo vật tư sau thi công" phải mở được chi tiết của từng dòng báo cáo.
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@/components/ui/toast'
import MaterialReportsPage from './MaterialReportsPage'

const report = {
  id: 'report-1',
  taskId: 'task-1',
  taskName: 'Thi công lớp Nền móng',
  taskType: 'WORK',
  workAreaId: 'area-1',
  areaName: 'Hang đá trung tâm',
  reportedBy: 'user-1',
  status: 'SUBMITTED',
  note: 'Còn dư 3 bao',
  reportedAt: '2026-12-07T02:00:00Z',
  items: [
    {
      id: 'item-1',
      materialId: 'mat-1',
      materialCode: 'VAT-007',
      materialName: 'Đá trang trí hang đá',
      unit: 'bao',
      allocatedQuantity: 5,
      reportedRemainingQuantity: 3,
      reportedDamagedQuantity: 0,
      reportedLostQuantity: 0,
    },
  ],
  version: 1,
}

const task = {
  id: 'task-1',
  title: 'Thi công lớp Nền móng',
  areaName: 'Hang đá trung tâm',
  backendStatus: 'COMPLETED',
}

vi.mock('@tanstack/react-query', () => ({
  useQueries: ({ queries }: { queries: { queryKey: unknown[] }[] }) =>
    queries.map((query) =>
      query.queryKey[0] === 'tasks'
        ? { data: [task], isPending: false }
        : { data: [report], isPending: false },
    ),
}))

vi.mock('../api', () => ({
  useVerifyMaterialReport: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useRequestMaterialReportRevision: () => ({ mutateAsync: vi.fn(), isPending: false }),
}))

vi.mock('@/lib/api', () => ({
  api: vi.fn(async () => ({ data: [] })),
  ApiError: class ApiError extends Error {},
}))

vi.mock('@/features/areas/api', () => ({
  useScopedAreas: () => ({ data: [{ id: 'area-1', name: 'Hang đá trung tâm', officerId: 'mo-1' }] }),
}))

vi.mock('@/lib/auth', () => ({
  useAuth: () => ({ user: { id: 'mo-1', role: 'MATERIAL_OFFICER' } }),
}))

vi.mock('@/features/tasks/api', () => ({
  mapTaskDtoToTask: (dto: Record<string, unknown>) => ({ ...dto, backendStatus: 'COMPLETED' }),
}))

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}))

describe('Báo cáo vật tư sau thi công', () => {
  it('mở chi tiết dòng báo cáo khi bấm vào dòng', async () => {
    const user = userEvent.setup()
    render(
      <ToastProvider>
        <MaterialReportsPage />
      </ToastProvider>,
    )

    const taskName = await screen.findByText('Thi công lớp Nền móng')
    await user.click(taskName)

    const dialog = await screen.findByRole('dialog', {
      name: /features\.materialReports\.detailTitle/,
    })
    expect((dialog as HTMLElement).textContent ?? '').toContain('Đá trang trí hang đá')
  })
})
