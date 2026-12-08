import { beforeEach, expect, test, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { ToastProvider } from '@/components/ui/toast'
import TaskDetailPage from './TaskDetailPage'

let backendStatus = 'OPEN'
let readyCalls: { taskId: string; version?: number }[] = []
// 26/11/2026: POST /tasks/{id}/start — nút "Bắt đầu làm" cho trưởng khu.
let startCalls: { taskId: string; version?: number }[] = []
let currentUserId = 'u1'
// 06/12/2026: card “Báo cáo vật tư” phụ thuộc người tạo việc / trưởng nhóm nhiệm vụ / báo cáo đã nộp.
let taskCreatedByUserId: string | undefined = undefined
let taskType: string | undefined = undefined
let teamLeaderAssignmentId: string | undefined = undefined
let assignmentsMock: Array<{ id: string; volunteerId: string; status: string; version: number }> = []
let materialReportsMock: Array<Record<string, unknown>> = []
let reviewPackageMock: Record<string, unknown> | undefined
let applicationsMock: Array<{
  id: string
  taskId: string
  volunteerId: string
  status: string
  version: number
  requestedAt?: string | null
  note?: string | null
}> = []
let approvedApplications: { applicationId: string; taskId: string; version: number }[] = []

vi.mock('../api', () => ({
  // TaskExecution: TaskDto có skills/materials nhưng test mock trả rỗng;
  // `backendStatus` là field quyết định nút thao tác nào được hiện.
  useTask: (id: string) => ({
    data: {
      id,
      areaId: 'a1',
      title: 'Gắn bạt che mưa phía sau hang',
      description: 'Gắn bạt che mưa',
      status: 'TODO',
      backendStatus,
      assignees: [],
      skills: [],
      materialIds: [],
      dueDate: '2026-12-20',
      startAt: null,
      volunteersNeeded: 2,
      estimateHours: 4,
      version: 3,
      createdByUserId: taskCreatedByUserId,
      taskType,
      teamLeaderAssignmentId,
    },
    isPending: false,
  }),
  useReadyTask: () => ({
    mutateAsync: vi.fn(async (vars: { taskId: string; version?: number }) => {
      readyCalls.push(vars)
      backendStatus = 'NOT_STARTED'
      return vars
    }),
    isPending: false,
  }),
  useStartTask: () => ({
    mutateAsync: vi.fn(async (vars: { taskId: string; version?: number }) => {
      startCalls.push(vars)
      backendStatus = 'IN_PROGRESS'
      return { task: { id: vars.taskId }, warnings: [] }
    }),
    isPending: false,
  }),
  useReplaceCompletionCriteria: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useUnassign: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useReplaceTaskSkills: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useApproveTask: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useRequestTaskRevision: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useTaskProgress: () => ({ data: [], isPending: false }),
  useTaskReviewPackage: () => ({ data: reviewPackageMock, isPending: false }),
  useTaskAssignments: () => ({ data: assignmentsMock, isPending: false }),
  useTaskApplications: () => ({ data: applicationsMock, isPending: false }),
  // 12/11/2026: điều kiện bắt đầu việc — test này không quan tâm panel đó.
  useTaskStartEligibility: () => ({ data: undefined, isPending: false }),
  useApproveApplication: () => ({
    mutateAsync: vi.fn(async (vars: { applicationId: string; taskId: string; version: number }) => {
      approvedApplications.push(vars)
      return vars
    }),
    isPending: false,
  }),
  useRejectApplication: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useAssignVolunteer: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useMarkAssignmentNoShow: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useSetTaskTeamLeader: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useClearTaskTeamLeader: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useCancelTask: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useReplaceTaskMaterials: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useVolunteerMatches: () => ({ data: [], isPending: false }),
  getTaskEvidenceUrl: vi.fn(),
  useSkillsCatalog: () => ({ data: [{ id: 's1', code: 'MOC', name: 'Thợ mộc', status: 'ACTIVE' }], isPending: false }),
}))

vi.mock('@/features/areas/api', () => ({
  useAreas: () => ({
    data: [{ id: 'a1', name: 'Hang đá Bê-lem', leaderId: 'u1' }],
    isPending: false,
  }),
}))

// Báo cáo vật tư của việc (`GET /tasks/{id}/material-reports`) — quyết định card nộp/nộp lại.
vi.mock('@/features/materialReports/api', () => ({
  useTaskMaterialReports: () => ({ data: materialReportsMock, isPending: false }),
  useSubmitMaterialReport: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useTaskAllocationLines: () => ({ data: [], isPending: false }),
}))

// BE chỉ cho LEADER phụ trách khu vực thao tác (403 WORK_AREA_ACCESS_DENIED).
vi.mock('@/lib/auth', () => ({
  useAuth: () => ({
    user: { id: currentUserId, name: 'Trưởng khu', email: 'leader@test.vn', role: 'LEADER' },
    isPending: false,
  }),
}))

vi.mock('@/features/materials/api', () => ({
  useMaterials: () => ({ data: [], isPending: false }),
}))

vi.mock('@/features/users/api', () => ({
  useUsers: () => ({ data: [], isPending: false }),
}))

// Vật tư MO đã cấp cho việc (`GET /material-allocations?taskId=…`).
vi.mock('@/features/allocations/api', () => ({
  useAllocations: () => ({
    data: [
      {
        id: 'al1',
        workAreaId: 'a1',
        workAreaName: 'Hang đá Bê-lem',
        taskId: 't6',
        allocatedBy: 'mo',
        allocationDate: '2026-11-05',
        items: [
          {
            materialId: 'm1',
            materialCode: 'VAT-1',
            materialName: 'Bóng đèn LED 9W',
            unit: 'bóng',
            allocatedQuantity: 5,
          },
        ],
      },
    ],
    isPending: false,
  }),
}))

beforeEach(() => {
  backendStatus = 'OPEN'
  readyCalls = []
  startCalls = []
  currentUserId = 'u1'
  applicationsMock = []
  approvedApplications = []
  taskCreatedByUserId = undefined
  taskType = undefined
  teamLeaderAssignmentId = undefined
  assignmentsMock = []
  materialReportsMock = []
  reviewPackageMock = undefined
})

function renderDetail(path: string, route: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path={route} element={<TaskDetailPage />} />
          </Routes>
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  )
}

test('việc OPEN: bấm "Bắt đầu làm" → gọi POST /tasks/{id}/start với version thật (bỏ phát hành việc)', async () => {
  renderDetail('/leader/tasks/t6', '/leader/tasks/:id')
  expect(await screen.findByText('Gắn bạt che mưa phía sau hang')).toBeDefined()
  expect(screen.queryByRole('button', { name: 'Phát hành việc' })).toBeNull()

  await userEvent.click(screen.getByRole('button', { name: 'Bắt đầu làm' }))

  expect(startCalls).toEqual([{ taskId: 't6', version: 3 }])
})

test('không còn nút chuyển trạng thái chưa có API (Phát hành việc / Mở lại)', async () => {
  renderDetail('/leader/tasks/t6', '/leader/tasks/:id')
  expect(await screen.findByText('Gắn bạt che mưa phía sau hang')).toBeDefined()

  expect(screen.queryByRole('button', { name: 'Mở lại' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Phát hành việc' })).toBeNull()
})

test('việc đã phát hành (NOT_STARTED): bấm "Bắt đầu làm" → gọi POST /tasks/{id}/start với version thật', async () => {
  backendStatus = 'NOT_STARTED'
  renderDetail('/leader/tasks/t6', '/leader/tasks/:id')
  expect(await screen.findByText('Gắn bạt che mưa phía sau hang')).toBeDefined()

  await userEvent.click(screen.getByRole('button', { name: 'Bắt đầu làm' }))

  expect(startCalls).toEqual([{ taskId: 't6', version: 3 }])
})

test('hiện vật tư MO đã cấp cho việc', async () => {
  renderDetail('/leader/tasks/t6', '/leader/tasks/:id')
  expect(await screen.findByText('Gắn bạt che mưa phía sau hang')).toBeDefined()

  expect(screen.getByText('Đã cấp')).toBeDefined()
  expect(screen.getByText('Bóng đèn LED 9W')).toBeDefined()
  expect(screen.getByText('×5')).toBeDefined()
})

test('định dạng số lẻ trong báo cáo vật tư theo locale vi-VN', async () => {
  materialReportsMock = [
    {
      id: 'r1',
      taskId: 't6',
      taskName: 'Gắn bạt che mưa phía sau hang',
      workAreaId: 'a1',
      reportedBy: 'u1',
      status: 'VERIFIED',
      reportedAt: '2026-12-05T10:00:00+00:00',
      items: [
        {
          id: 'ri1',
          materialName: 'Tấm bạt',
          allocatedQuantity: 1.5,
          reportedRemainingQuantity: 2.5,
          reportedDamagedQuantity: 3.5,
          reportedLostQuantity: 4.5,
        },
      ],
      version: 1,
    },
  ]

  renderDetail('/leader/tasks/t6', '/leader/tasks/:id')

  expect(await screen.findByRole('cell', { name: '1,5' })).toBeDefined()
  expect(screen.getByRole('cell', { name: '2,5' })).toBeDefined()
  expect(screen.getByRole('cell', { name: '3,5' })).toBeDefined()
  expect(screen.getByRole('cell', { name: '4,5' })).toBeDefined()
})

test('định dạng giờ được duyệt, không hiển thị chuỗi thập phân dài', async () => {
  backendStatus = 'SUBMITTED'
  reviewPackageMock = { approvedHours: 1 / 60, progress: [] }

  renderDetail('/leader/tasks/t6', '/leader/tasks/:id')

  expect(await screen.findByText('0,02 giờ được duyệt')).toBeDefined()
})

test('việc đã xong + đã chỉ định trưởng nhóm (TNV): trưởng khu TẠO việc vẫn nộp được báo cáo vật tư', async () => {
  // 06/12/2026 (BUG): trưởng nhóm nhiệm vụ là TNV nên không vào web được; nếu chỉ so với trưởng nhóm
  // thì card báo cáo biến mất với đúng người tạo việc — trong khi BE vẫn cho người tạo việc nộp.
  backendStatus = 'COMPLETED'
  taskCreatedByUserId = 'u1'
  teamLeaderAssignmentId = 'as1'
  assignmentsMock = [{ id: 'as1', volunteerId: 'v1', status: 'ACCEPTED', version: 1 }]

  renderDetail('/leader/tasks/t6', '/leader/tasks/:id')
  expect(await screen.findByText('Gắn bạt che mưa phía sau hang')).toBeDefined()

  expect(screen.getByRole('button', { name: 'Báo cáo vật tư' })).toBeDefined()
})

test('báo cáo bị MO trả lại: người tạo việc nộp lại được dù đã có trưởng nhóm nhiệm vụ', async () => {
  backendStatus = 'COMPLETED'
  taskCreatedByUserId = 'u1'
  teamLeaderAssignmentId = 'as1'
  assignmentsMock = [{ id: 'as1', volunteerId: 'v1', status: 'ACCEPTED', version: 1 }]
  materialReportsMock = [
    {
      id: 'r1',
      taskId: 't6',
      taskName: 'Gắn bạt che mưa phía sau hang',
      taskType: 'WORK',
      workAreaId: 'a1',
      reportedBy: 'u1',
      status: 'REVISION_REQUIRED',
      revisionReason: 'Số dư không khớp phiếu cấp',
      reportedAt: '2026-12-05T10:00:00+00:00',
      items: [],
      version: 2,
    },
  ]

  renderDetail('/leader/tasks/t6', '/leader/tasks/:id')
  expect(await screen.findByText('Gắn bạt che mưa phía sau hang')).toBeDefined()

  expect(screen.getByText('Lý do trả lại: Số dư không khớp phiếu cấp')).toBeDefined()
  expect(screen.getByRole('button', { name: 'Nộp lại báo cáo' })).toBeDefined()
})

test('mount dưới /community/*: không có nút thao tác', async () => {
  renderDetail('/community/tasks/t6', '/community/tasks/:id')
  expect(await screen.findByText('Gắn bạt che mưa phía sau hang')).toBeDefined()
  expect(screen.queryByRole('button', { name: 'Phát hành việc' })).toBeNull()
})

test('trưởng khu không phụ trách khu vực: ẩn nút sửa kỹ năng/vật tư và báo rõ lý do', async () => {
  currentUserId = 'u2'
  renderDetail('/leader/tasks/t6', '/leader/tasks/:id')
  expect(await screen.findByText('Gắn bạt che mưa phía sau hang')).toBeDefined()

  expect(
    screen.getAllByText('Chỉ trưởng khu phụ trách khu vực này mới sửa được.').length,
  ).toBeGreaterThan(0)
  expect(screen.queryByRole('button', { name: 'Gán vật tư' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Sửa' })).toBeNull()
})

test('đơn đăng ký PENDING: duyệt được ngay trong chi tiết việc', async () => {
  applicationsMock = [
    {
      id: 'ap1',
      taskId: 't6',
      volunteerId: 'v1',
      status: 'PENDING',
      version: 2,
      requestedAt: '2026-11-04T01:00:00+00:00',
    },
  ]
  renderDetail('/leader/tasks/t6', '/leader/tasks/:id')
  expect(await screen.findByText('Gắn bạt che mưa phía sau hang')).toBeDefined()

  expect(screen.getByText('Đơn đăng ký chờ duyệt (1)')).toBeDefined()
  // Chưa ai nhận việc nhưng có đơn chờ duyệt → gợi ý rõ ràng.
  expect(
    screen.getByText('Chưa có ai nhận việc — 1 đơn đăng ký đang chờ bạn duyệt.'),
  ).toBeDefined()

  await userEvent.click(screen.getByRole('button', { name: 'Duyệt' }))

  expect(approvedApplications).toEqual([{ applicationId: 'ap1', taskId: 't6', version: 2 }])
})

test('việc đã phát hành (không còn OPEN): ẩn nút sửa và hiện gợi ý trạng thái', async () => {
  backendStatus = 'NOT_STARTED'
  renderDetail('/leader/tasks/t6', '/leader/tasks/:id')
  expect(await screen.findByText('Gắn bạt che mưa phía sau hang')).toBeDefined()

  expect(
    screen.getAllByText('Chỉ sửa được khi việc còn ở trạng thái OPEN (trước khi chuyển Sẵn sàng).')
      .length,
  ).toBeGreaterThan(0)
  expect(screen.queryByRole('button', { name: 'Gán vật tư' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Sửa' })).toBeNull()
})
