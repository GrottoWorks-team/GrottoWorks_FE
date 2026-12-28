import { beforeEach, expect, test, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { ToastProvider } from '@/components/ui/toast'
import AreaListPage from './AreaListPage'
import { AreaFormDialog } from './AreaFormDialog'
import { AreaAssignDialog } from './AreaAssignDialog'
import type { Season, WorkArea } from '@/types'

const mockSeasons: Season[] = [
  {
    id: 's0',
    parishId: 'p1',
    name: 'Mùa 2025',
    year: 2025,
    startDate: '2025-09-15',
    endDate: '2025-12-24',
    budget: 50_000_000,
    status: 'COMPLETED',
  },
  {
    id: 's1',
    parishId: 'p1',
    name: 'Mùa 2026',
    year: 2026,
    startDate: '2026-09-15',
    endDate: '2026-12-24',
    budget: 100_000_000,
    status: 'ACTIVE',
  },
  {
    id: 's2',
    parishId: 'p1',
    name: 'Mùa 2027',
    year: 2027,
    startDate: '2027-09-15',
    endDate: '2027-12-24',
    budget: 100_000_000,
    status: 'PLANNING',
  },
]

const mockAreas: WorkArea[] = [
  {
    id: 'a1',
    seasonId: 's1',
    name: 'Hang đá Bê-lem',
    type: 'GROTTO',
    level: 'PARISH',
    leaderId: 'u3',
    officerId: 'u4',
    progress: 35,
    volunteerCount: 12,
    taskCount: 8,
    status: 'NEEDS_CORRECTION',
    deadline: '2026-12-20',
  },
  {
    id: 'a2',
    seasonId: 's1',
    name: 'Cây thông lớn',
    type: 'TREE',
    level: 'PARISH',
    leaderId: 'u3',
    officerId: 'u4',
    progress: 50,
    volunteerCount: 8,
    taskCount: 4,
    status: 'IN_PROGRESS',
    deadline: '2026-12-20',
  },
  {
    id: 'a3',
    seasonId: 's1',
    name: 'Ánh sáng & đèn',
    type: 'LIGHTING',
    level: 'PARISH',
    leaderId: 'u5',
    officerId: 'u8',
    progress: 20,
    volunteerCount: 5,
    taskCount: 6,
    status: 'IN_PROGRESS',
    deadline: '2026-12-20',
  },
  {
    id: 'a4',
    seasonId: 's1',
    name: 'Sân khấu',
    type: 'STAGE',
    level: 'COMMUNITY',
    communityId: 'c1',
    leaderId: 'u6',
    officerId: 'u4',
    progress: 10,
    volunteerCount: 4,
    taskCount: 2,
    status: 'IN_PROGRESS',
    deadline: '2026-12-20',
  },
  {
    id: 'a5',
    seasonId: 's1',
    name: 'Sân nhà thờ',
    type: 'YARD',
    level: 'PARISH',
    leaderId: 'u7',
    officerId: 'u8',
    progress: 80,
    volunteerCount: 15,
    taskCount: 10,
    status: 'IN_PROGRESS',
    deadline: '2026-12-20',
  },
]

const mockCommunities = [
  { id: 'c1', name: 'Giáo khu Thánh Tâm' },
  { id: 'c2', name: 'Giáo khu Mẹ Lên Trời' },
]

const mockUsers = [
  { id: 'u3', name: 'Gioan Baotixita Hoàng Nam', role: 'LEADER', status: 'ACTIVE', parishId: 'p1' },
  { id: 'u4', name: 'Maria Lê Thị Mai', role: 'MO', status: 'ACTIVE', parishId: 'p1' },
  { id: 'u5', name: 'Giuse Vũ Hải', role: 'LEADER', status: 'ACTIVE', parishId: 'p1' },
  { id: 'u6', name: 'Phêrô Đỗ Văn Tuấn', role: 'LEADER', status: 'ACTIVE', parishId: 'p1', communityId: 'c1' },
  { id: 'u7', name: 'Tôma Nguyễn Văn Đức', role: 'LEADER', status: 'ACTIVE', parishId: 'p1' },
  { id: 'u8', name: 'Phêrô Quang', role: 'MO', status: 'ACTIVE', parishId: 'p1' },
]

vi.mock('@/lib/auth', () => ({
  useAuth: () => {
    const token = localStorage.getItem('grotto-token')
    if (token === 'demo-community') return { user: { id: 'uc', name: 'Community', role: 'COMMUNITY', parishId: 'p1', communityId: 'c1' }, isPending: false }
    if (token === 'demo-u2') {
      return {
        user: { id: 'u2', name: 'Giuse Bình', role: 'PARISH', parishId: 'p1' },
        isPending: false,
      }
    }
    if (token === 'demo-u1') {
      return {
        user: { id: 'u1', name: 'LM. Phaolô', role: 'ADMIN' },
        isPending: false,
      }
    }
    return { user: null, isPending: false }
  },
  AuthProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}))

vi.mock('@/features/areas/api', () => ({
  useAreas: (seasonIds?: string[]) => {
    if (!seasonIds || seasonIds.length === 0) {
      return { data: mockAreas, isPending: false }
    }
    return {
      data: mockAreas.filter((a) => a.seasonId && seasonIds.includes(a.seasonId)),
      isPending: false,
    }
  },
  useSeasons: () => ({ data: mockSeasons, isPending: false }),
  useCommunities: () => ({ data: mockCommunities, isPending: false }),
  useUsers: () => ({ data: mockUsers, isPending: false }),
  useCreateArea: () => ({ mutateAsync: vi.fn().mockResolvedValue({ id: 'a-new' }), isPending: false }),
  useUpdateArea: () => ({ mutateAsync: vi.fn().mockResolvedValue({ id: 'a1' }), isPending: false }),
  useAssignWorkAreaCommunity: () => ({ mutateAsync: vi.fn().mockResolvedValue({}), isPending: false }),
  useAssignWorkAreaLeader: () => ({ mutateAsync: vi.fn().mockResolvedValue({}), isPending: false }),
  useAssignWorkAreaMaterialOfficer: () => ({ mutateAsync: vi.fn().mockResolvedValue({}), isPending: false }),
  useArea: (id?: string) => ({ data: mockAreas.find((a) => a.id === id), isPending: false }),
  useAreaProgress: () => ({ data: undefined, isPending: false }),
  useConfirmAreaNoWork: () => ({ mutateAsync: vi.fn().mockResolvedValue({ id: 'a1' }), isPending: false }),
}))

vi.mock('@/features/season/api', () => ({
  useSeasons: () => ({ data: mockSeasons, isPending: false }),
}))

// Mô phỏng mùa đang chọn trên header (SeasonProvider thật). Đổi `seasonCtx.seasonId`
// rồi `rerender` để mô phỏng người dùng đổi mùa ở header.
const seasonCtx = vi.hoisted(() => ({ seasonId: 's1' as string | undefined }))
vi.mock('@/features/season/season-context', () => ({
  useSeasonContext: () => ({
    seasonId: seasonCtx.seasonId,
    seasons: [],
    season: null,
    selectSeason: () => undefined,
    isPending: false,
  }),
  useSeasonLocked: (seasonId?: string) => {
    const season = mockSeasons.find(item => item.id === (seasonId ?? seasonCtx.seasonId))
    return season?.status === 'COMPLETED' || season?.status === 'ARCHIVED'
  },
}))

vi.mock('@/features/communities/api', () => ({
  useCommunities: () => ({ data: mockCommunities, isPending: false }),
}))

vi.mock('@/features/users/api', () => ({
  useUsers: () => ({ data: mockUsers, isPending: false }),
}))

vi.mock('@/features/parish/api', () => ({
  useWorkAreaCategories: () => ({
    data: [
      { id: 'cat1', name: 'Hang đá', code: 'GROTTO', status: 'ACTIVE' },
      { id: 'cat2', name: 'Cây thông', code: 'TREE', status: 'ACTIVE' },
    ],
    isPending: false,
  }),
}))

beforeEach(() => {
  localStorage.removeItem('grotto-token')
  seasonCtx.seasonId = 's1'
  mockSeasons[0].status = 'COMPLETED'
  mockSeasons[1].status = 'ACTIVE'
})

test('hiện 5 thẻ khu vực (grid mặc định) từ seed khi chưa đăng nhập', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <MemoryRouter>
          <AreaListPage />
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  )
  for (const name of [
    'Hang đá Bê-lem',
    'Cây thông lớn',
    'Ánh sáng & đèn',
    'Sân khấu',
    'Sân nhà thờ',
  ]) {
    expect(await screen.findByText(name)).toBeDefined()
  }
  expect((await screen.findAllByText(/Mùa 2026/i)).length).toBeGreaterThan(0)
})

test('COMMUNITY chỉ thấy khu vực thuộc giáo khu của mình', async () => {
  localStorage.setItem('grotto-token', 'demo-community')
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <MemoryRouter>
          <AreaListPage />
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  )
  expect(await screen.findByText('Sân khấu')).toBeDefined()
  expect(screen.queryByText('Hang đá Bê-lem')).toBeNull()
  expect(screen.queryByText('Cây thông lớn')).toBeNull()
  expect(screen.queryByText('Ánh sáng & đèn')).toBeNull()
  expect(screen.queryByText('Sân nhà thờ')).toBeNull()
})

test('Lọc khu vực theo mùa: chọn mùa 2025 thì không có khu nào, chọn mùa 2026 thì có 5 khu', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <MemoryRouter>
          <AreaListPage />
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  )
  const seasonSelect = (await screen.findByLabelText(/Lọc theo mùa/i)) as HTMLSelectElement
  expect(seasonSelect).toBeDefined()

  await screen.findByRole('option', { name: /2025/i })

  await userEvent.selectOptions(seasonSelect, 's0')
  expect(await screen.findByText(/Chưa có khu vực nào/i)).toBeDefined()

  await userEvent.selectOptions(seasonSelect, 's1')
  expect(await screen.findByText('Hang đá Bê-lem')).toBeDefined()
})

test('Bộ lọc mùa của trang: đi theo mùa header và chọn "Tất cả mùa" thì giữ nguyên', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  // Hàm tạo element mới mỗi lần — React bail out nếu rerender cùng tham chiếu.
  const tree = () => (
    <QueryClientProvider client={client}>
      <ToastProvider>
        <MemoryRouter>
          <AreaListPage />
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>
  )
  const { rerender } = render(tree())

  const seasonSelect = (await screen.findByLabelText(/Lọc theo mùa/i)) as HTMLSelectElement
  await screen.findByRole('option', { name: /2025/i })
  // Mặc định bám mùa đang chọn trên header
  await waitFor(() => expect(seasonSelect.value).toBe('s1'))

  // Bug 23/10/2026: chọn "Tất cả" xoá `?season` khỏi URL, effect cũ lại bật về mùa header.
  await userEvent.selectOptions(seasonSelect, 'all')
  expect(seasonSelect.value).toBe('all')
  expect(await screen.findByText('Hang đá Bê-lem')).toBeDefined()

  // Đổi mùa ở header → trang đi theo
  seasonCtx.seasonId = 's0'
  rerender(tree())
  await waitFor(() => expect(seasonSelect.value).toBe('s0'))
})

test('AreaFormDialog: tự lấy mùa hiện tại, không có combobox chọn mùa', async () => {
  localStorage.setItem('grotto-token', 'demo-u1')
  seasonCtx.seasonId = 's2'
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <ToastProvider><AreaFormDialog onClose={() => {}} /></ToastProvider>
    </QueryClientProvider>,
  )
  await waitFor(() => expect((document.querySelector('input[name="seasonId"]') as HTMLInputElement).value).toBe('s2'))
  expect(document.querySelector('select#area-season')).toBeNull()
  expect((screen.getByLabelText(/^Mùa Giáng sinh$/i) as HTMLInputElement).readOnly).toBe(true)
})

test('AreaFormDialog: COMMUNITY khóa select communityId', async () => {
  localStorage.setItem('grotto-token', 'demo-community')
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <AreaFormDialog onClose={() => {}} />
      </ToastProvider>
    </QueryClientProvider>,
  )
  const selectComm = (await screen.findByLabelText(/Giáo khu/i)) as HTMLSelectElement
  expect(selectComm.disabled).toBe(true)
  expect(selectComm.value).toBe('c1')
  const leaderSelect = screen.getByLabelText(/^Trưởng khu/i)
  expect(leaderSelect.querySelector('option[value="u6"]')).toBeTruthy()
  expect(leaderSelect.querySelector('option[value="u3"]')).toBeNull()
})

test('AreaFormDialog: ADMIN chọn đơn vị khi tạo mới', async () => {
  localStorage.setItem('grotto-token', 'demo-u1')
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <AreaFormDialog onClose={() => {}} />
      </ToastProvider>
    </QueryClientProvider>,
  )
  const levelSelect = (await screen.findByLabelText(/^Cấp/i)) as HTMLSelectElement
  expect(levelSelect.disabled).toBe(false)
})

test('AreaFormDialog: mùa đang lập kế hoạch thì PARISH chọn được giáo khu khác', async () => {
  localStorage.setItem('grotto-token', 'demo-u1')
  // 08/12/2026: chỉ mùa PLANNING mới đổi được cộng đoàn phụ trách → dùng một mùa đang lập kế hoạch.
  seasonCtx.seasonId = 's2'
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <AreaFormDialog onClose={() => {}} defaultSeasonId="s2" />
      </ToastProvider>
    </QueryClientProvider>,
  )
  const levelSelect = (await screen.findByLabelText(/^Cấp/i)) as HTMLSelectElement
  expect(levelSelect.disabled).toBe(false)
  await userEvent.selectOptions(levelSelect, 'COMMUNITY')
  const parishCommSelect = (await screen.findByLabelText(/Giáo khu/i)) as HTMLSelectElement
  expect(parishCommSelect.disabled).toBe(false)
  expect(screen.queryByText(/Chỉ đổi được giáo khu phụ trách/)).toBeNull()
  seasonCtx.seasonId = 's1'
})

test('AreaFormDialog: validate deadline trước ngày bắt đầu mùa', async () => {
  localStorage.setItem('grotto-token', 'demo-u1')
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <AreaFormDialog onClose={() => {}} defaultSeasonId="s2" />
      </ToastProvider>
    </QueryClientProvider>,
  )

  const nameInput = await screen.findByLabelText(/Tên khu vực/i)
  await userEvent.type(nameInput, 'Khu thử nghiệm')

  const leaderSelect = await screen.findByLabelText(/^Trưởng khu/i)
  await userEvent.selectOptions(leaderSelect, 'u3')

  const officerSelect = await screen.findByLabelText(/^Thủ kho/i)
  await userEvent.selectOptions(officerSelect, 'u4')

  const deadlineInput = await screen.findByLabelText(/Hạn hoàn thành/i)
  await userEvent.type(deadlineInput, '2027-09-01')

  const saveBtn = screen.getByRole('button', { name: /Lưu/i })
  await userEvent.click(saveBtn)

  expect(await screen.findByText(/Hạn hoàn thành phải từ ngày bắt đầu mùa trở đi/i)).toBeDefined()
})

test('AreaFormDialog: hiển thị ô startDate, categoryId và validate startDate sau deadline', async () => {
  localStorage.setItem('grotto-token', 'demo-u1')
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <AreaFormDialog onClose={() => {}} defaultSeasonId="s2" />
      </ToastProvider>
    </QueryClientProvider>,
  )

  const catSelect = (await screen.findByLabelText(/Danh mục khu vực|Category/i)) as HTMLSelectElement
  expect(catSelect).toBeDefined()
  expect(catSelect.querySelector('option[value="cat1"]')).toBeDefined()

  const startDateInput = (await screen.findByLabelText(/Ngày bắt đầu|Start date/i)) as HTMLInputElement
  expect(startDateInput).toBeDefined()

  const nameInput = await screen.findByLabelText(/Tên khu vực/i)
  await userEvent.type(nameInput, 'Khu ngày lỗi')

  const leaderSelect = await screen.findByLabelText(/^Trưởng khu/i)
  await userEvent.selectOptions(leaderSelect, 'u3')

  const officerSelect = await screen.findByLabelText(/^Thủ kho/i)
  await userEvent.selectOptions(officerSelect, 'u4')

  await userEvent.type(startDateInput, '2027-12-23')
  const deadlineInput = await screen.findByLabelText(/Hạn hoàn thành/i)
  await userEvent.type(deadlineInput, '2027-12-20')

  const saveBtn = screen.getByRole('button', { name: /Lưu/i })
  await userEvent.click(saveBtn)

  expect(await screen.findByText(/Ngày bắt đầu không được sau hạn hoàn thành/i)).toBeDefined()
})

test('AreaAssignDialog: hiển thị thông tin thời hạn và phân công thành công', async () => {
  const dummyArea: WorkArea = {
    id: 'a1',
    seasonId: 's1',
    name: 'Hang đá Bê-lem',
    type: 'GROTTO',
    level: 'PARISH',
    leaderId: 'u3',
    officerId: 'u4',
    progress: 35,
    volunteerCount: 12,
    taskCount: 8,
    status: 'NEEDS_CORRECTION',
    deadline: '2026-12-20',
    description: 'Khu vực hang đá chính',
  }

  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  let closed = false
  render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <AreaAssignDialog area={dummyArea} onClose={() => { closed = true }} />
      </ToastProvider>
    </QueryClientProvider>,
  )

  expect(await screen.findByText(/Phân công khu vực Hang đá Bê-lem/i)).toBeDefined()
  expect(screen.getByText('20/12/2026')).toBeDefined()

  const officerSelect = (await screen.findByLabelText(/Gán thủ kho|Thủ kho/i)) as HTMLSelectElement
  await screen.findByRole('option', { name: /Phêrô Quang/i })
  await userEvent.selectOptions(officerSelect, 'u8')

  const saveBtn = screen.getByRole('button', { name: /Lưu/i })
  await userEvent.click(saveBtn)

  await waitFor(() => expect(closed).toBe(true))
})

// 12/11/2026: "tạo khu vực thì parish phải tạo luôn readiness" — form tạo khu vực bắt buộc
// có ≥1 tiêu chí và gọi Readiness ngay trong cùng lần lưu.
const readinessSpy = vi.hoisted(() => ({ create: vi.fn() }))

vi.mock('@/features/checklist/api', () => ({
  useCreateReadinessCheck: () => ({ mutateAsync: readinessSpy.create, isPending: false }),
}))

async function fillCreateAreaForm() {
  const nameInput = await screen.findByLabelText(/Tên khu vực/i)
  await userEvent.type(nameInput, 'Khu sẵn sàng')
  const leaderSelect = await screen.findByLabelText(/^Trưởng khu/i)
  await userEvent.selectOptions(leaderSelect, 'u3')
  const officerSelect = await screen.findByLabelText(/^Thủ kho/i)
  await userEvent.selectOptions(officerSelect, 'u4')
}

test('AreaFormDialog: thiếu tiêu chí sẵn sàng thì không tạo khu vực', async () => {
  seasonCtx.seasonId = 's2'
  localStorage.setItem('grotto-token', 'demo-u1')
  readinessSpy.create.mockReset()
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <AreaFormDialog onClose={() => {}} defaultSeasonId="s2" />
      </ToastProvider>
    </QueryClientProvider>,
  )

  await fillCreateAreaForm()
  await userEvent.click(screen.getByRole('button', { name: /Lưu/i }))

  expect(
    await screen.findByText(/Cần ít nhất 1 tiêu chí có tên thì mới tạo được khu vực/i),
  ).toBeDefined()
  expect(readinessSpy.create).not.toHaveBeenCalled()
})

test('AreaFormDialog: tạo khu vực xong thì tạo luôn phiếu sẵn sàng với tiêu chí đã nhập', async () => {
  seasonCtx.seasonId = 's2'
  localStorage.setItem('grotto-token', 'demo-u1')
  readinessSpy.create.mockReset()
  readinessSpy.create.mockResolvedValue({ id: 'check-1' })
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <AreaFormDialog onClose={() => {}} defaultSeasonId="s2" />
      </ToastProvider>
    </QueryClientProvider>,
  )

  await fillCreateAreaForm()
  await userEvent.type(await screen.findByLabelText(/Tên hạng mục 1/i), 'Khung chắc chắn')
  await userEvent.click(screen.getByRole('button', { name: /Thêm hạng mục/i }))
  await userEvent.type(await screen.findByLabelText(/Tên hạng mục 2/i), 'Đèn hoạt động')
  await userEvent.click(screen.getByRole('button', { name: /Lưu/i }))

  await waitFor(() => expect(readinessSpy.create).toHaveBeenCalledTimes(1))
  expect(readinessSpy.create.mock.calls[0][0]).toMatchObject({
    workAreaId: 'a-new',
    items: [
      { name: 'Khung chắc chắn', mandatory: true },
      { name: 'Đèn hoạt động', mandatory: true },
    ],
  })
})

// 03/12/2026: nút bút chì phải mở dialog sửa khu vực (kèm ước lượng vật tư), không được
// "click xuyên" xuống `onRowClick` của DataTable — trước đây bấm bút chì là nhảy sang
// `/community/areas/:id/tasks` nên người dùng không bao giờ thấy form sửa.
test('bấm bút chì trong bảng mở dialog sửa khu vực và không điều hướng sang trang nhiệm vụ', async () => {
  localStorage.setItem('grotto-token', 'demo-u2') // COMMUNITY → canEdit = true
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <MemoryRouter initialEntries={['/community/areas']}>
          <Routes>
            <Route path="/community/areas" element={<AreaListPage />} />
            <Route path="/community/areas/:id/tasks" element={<p>TRANG NHIỆM VỤ</p>} />
          </Routes>
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  )

  await userEvent.click(await screen.findByRole('button', { name: /Dạng bảng/i }))
  const editButtons = await screen.findAllByLabelText(/^Sửa$/i)
  await userEvent.click(editButtons[0])

  expect(await screen.findByRole('dialog', { name: /Sửa khu vực/i })).toBeDefined()
  expect(screen.queryByText('TRANG NHIỆM VỤ')).toBeNull()
})

// Preserve the button behavior from before 96b0aca; planning-only creation remains a BE rule.
test.each(
  (['demo-u2', 'demo-community'] as const).flatMap(token =>
    (['PLANNING', 'ACTIVE', 'READY', 'COMPLETED', 'ARCHIVED'] as const).map(status => ({ token, status }))),
)('nút tạo khu vực giữ hành vi cũ: $token / $status', async ({ token, status }) => {
  localStorage.setItem('grotto-token', token)
  mockSeasons[1].status = status
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <ToastProvider><MemoryRouter><AreaListPage /></MemoryRouter></ToastProvider>
    </QueryClientProvider>,
  )
  const create = screen.queryByRole('button', { name: /^Tạo khu vực$/i })
  if (status === 'COMPLETED' || status === 'ARCHIVED') {
    expect(create).toBeNull()
    return
  }
  expect(create).not.toBeNull()
  await userEvent.click(create!)
  await waitFor(() => expect((document.querySelector('input[name="seasonId"]') as HTMLInputElement).value).toBe('s1'))
  expect((screen.getByRole('button', { name: /^Lưu$/i }) as HTMLButtonElement).disabled).toBe(false)
})

test.each(['COMPLETED', 'ARCHIVED'] as const)('tạo khu vực bỏ qua mùa cũ %s và lấy mùa hiện tại', async status => {
  localStorage.setItem('grotto-token', 'demo-u2')
  seasonCtx.seasonId = 's0'
  mockSeasons[0].status = status
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(<QueryClientProvider client={client}><ToastProvider>
    <AreaFormDialog defaultSeasonId="s0" onClose={() => {}} />
  </ToastProvider></QueryClientProvider>)
  await waitFor(() => expect((document.querySelector('input[name="seasonId"]') as HTMLInputElement).value).toBe('s1'))
  expect(document.querySelector('select#area-season')).toBeNull()
})


function renderAssignmentList(token: string) {
  localStorage.setItem('grotto-token', token)
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <ToastProvider><MemoryRouter><AreaListPage /></MemoryRouter></ToastProvider>
    </QueryClientProvider>,
  )
}

test.each([
  ['demo-u2', 'Hang đá Bê-lem', 'u3', 'u4'],
  ['demo-community', 'Sân khấu', 'u6', ''],
])('grid: %s mở phân công cho khu vực của mình', async (token, name, leaderId, officerId) => {
  renderAssignmentList(token)
  const card = (await screen.findByText(name)).closest('section')!
  await userEvent.click(within(card).getByRole('button', { name: 'Phân công' }))
  const dialog = await screen.findByRole('dialog')
  expect(within(dialog).getByText('Phân công khu vực ' + name)).toBeDefined()
  expect((within(dialog).getByLabelText(/Gán trưởng ban/i) as HTMLSelectElement).value).toBe(leaderId)
  expect((within(dialog).getByLabelText(/Gán thủ kho|Thủ kho/i) as HTMLSelectElement).value).toBe(officerId)
})

test('grid: giáo xứ không phân công khu vực thuộc giáo họ', async () => {
  renderAssignmentList('demo-u2')
  const card = (await screen.findByText('Sân khấu')).closest('section')!
  expect(within(card).queryByRole('button', { name: 'Phân công' })).toBeNull()
})

test.each([
  ['demo-u2', 'Hang đá Bê-lem'],
  ['demo-community', 'Sân khấu'],
])('panel chi tiết: %s chuyển sang form phân công và đóng panel cũ', async (token, name) => {
  renderAssignmentList(token)
  const card = (await screen.findByText(name)).closest('section')!
  await userEvent.click(within(card).getByRole('button', { name: 'Chi tiết' }))
  const panel = await screen.findByRole('dialog')
  await userEvent.click(within(panel).getByRole('button', { name: 'Phân công' }))
  expect(await screen.findByText('Phân công khu vực ' + name)).toBeDefined()
  expect(screen.getAllByRole('dialog')).toHaveLength(1)
  expect(document.body.contains(panel)).toBe(false)
})

test('mùa đã hoàn tất: grid và panel chi tiết không có nút phân công', async () => {
  mockSeasons[1].status = 'COMPLETED'
  renderAssignmentList('demo-u2')
  const card = (await screen.findByText('Hang đá Bê-lem')).closest('section')!
  expect(within(card).queryByRole('button', { name: 'Phân công' })).toBeNull()
  await userEvent.click(within(card).getByRole('button', { name: 'Chi tiết' }))
  const panel = await screen.findByRole('dialog')
  expect(within(panel).queryByRole('button', { name: 'Phân công' })).toBeNull()
})
