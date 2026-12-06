import { beforeEach, expect, test, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ToastProvider } from '@/components/ui/toast'
import i18n from '@/lib/i18n'
import ReportPage from './ReportPage'
import type { ReportData, ReportQuery, ReportType } from '../api'
import type { RecognitionRankingDto } from '@/features/recognition/api'

const mockReports: Record<ReportType, ReportData> = {
  TASKS: {
    reportType: 'TASKS',
    parishId: 'p1',
    seasonId: 's1',
    generatedAt: '2026-10-30T10:00:00+00:00',
    generatedBy: 'u1',
    scope: 'PARISH',
    filters: { seasonId: 's1' },
    columns: [
      { key: 'taskName', label: 'Nhiệm vụ' },
      { key: 'hours', label: 'Giờ', unit: 'h' },
      { key: 'overdue', label: 'Trễ hạn' },
    ],
    rows: [
      { taskName: 'Xây nền hang đá', hours: 10, overdue: false },
      { taskName: 'Lắp đèn', hours: 4, overdue: true },
    ],
    totals: { tasks: 10, completed: 6, overdue: 1, hours: 14 },
    notes: ['Số liệu tính đến hết mùa.'],
  },
  MATERIALS: {
    reportType: 'MATERIALS',
    parishId: 'p1',
    seasonId: 's1',
    generatedAt: '2026-10-30T10:00:00+00:00',
    generatedBy: 'u1',
    scope: 'PARISH',
    filters: { seasonId: 's1' },
    columns: [
      { key: 'workArea', label: 'Khu vực' },
      { key: 'material', label: 'Vật tư' },
      { key: 'shortage', label: 'Còn thiếu', unit: 'unit' },
    ],
    rows: [{ workArea: 'Khu A', material: 'Đá dăm', shortage: 5 }],
    totals: { lines: 10, linesWithShortage: 3, parishLines: 4 },
    notes: [],
  },
  PURCHASES: {
    reportType: 'PURCHASES',
    parishId: 'p1',
    seasonId: 's1',
    generatedAt: '2026-10-30T10:00:00+00:00',
    generatedBy: 'u1',
    scope: 'PARISH',
    filters: { seasonId: 's1' },
    columns: [
      { key: 'workArea', label: 'Khu vực' },
      { key: 'estimatedTotal', label: 'Dự toán', unit: 'VND' },
      { key: 'actualCost', label: 'Chi phí thực tế', unit: 'VND' },
    ],
    rows: [{ workArea: 'Khu A', estimatedTotal: 200_000_000, actualCost: 50_000_000 }],
    totals: {
      requests: 8,
      pendingApproval: 2,
      rejected: 1,
      estimatedApproved: 200_000_000,
      actualCost: 50_000_000,
    },
    notes: [],
  },
  CONTRIBUTIONS: {
    reportType: 'CONTRIBUTIONS',
    parishId: 'p1',
    seasonId: 's1',
    generatedAt: '2026-10-30T10:00:00+00:00',
    generatedBy: 'u1',
    scope: 'PARISH',
    filters: { seasonId: 's1' },
    columns: [
      { key: 'donorId', label: 'Donor' },
      { key: 'receivedAmount', label: 'Tiền đã nhận', unit: 'VND' },
      { key: 'receivedUsableQuantity', label: 'Vật tư nhận', unit: 'unit' },
    ],
    rows: [{ donorId: 'D1', receivedAmount: 12_000_000, receivedUsableQuantity: 45 }],
    totals: {
      donations: 12,
      openPledges: 3,
      receivedMoney: 12_000_000,
      receivedUsableQuantity: 45,
      receivedUnusableQuantity: 2,
    },
    notes: [],
  },
  ATTENDANCE: {
    reportType: 'ATTENDANCE',
    parishId: 'p1',
    seasonId: 's1',
    generatedAt: '2026-10-30T10:00:00+00:00',
    generatedBy: 'u1',
    scope: 'PARISH',
    filters: { seasonId: 's1' },
    columns: [
      { key: 'volunteer', label: 'Volunteer' },
      { key: 'workArea', label: 'Khu vực' },
      { key: 'sessions', label: 'Số lần' },
      { key: 'approvedHours', label: 'Giờ được duyệt', unit: 'h' },
    ],
    rows: [
      { volunteerUserId: 'v1', volunteer: 'An', workArea: 'Khu A', sessions: 3, approvedHours: 10 },
      { volunteerUserId: 'v1', volunteer: 'An', workArea: 'Khu B', sessions: 2, approvedHours: 8 },
      { volunteerUserId: 'v2', volunteer: 'Bình', workArea: 'Khu A', sessions: 4, approvedHours: 14 },
      { volunteerUserId: 'v3', volunteer: 'Chi', workArea: 'Khu A', sessions: 3, approvedHours: 11 },
      { volunteerUserId: 'v4', volunteer: 'Dũng', workArea: 'Khu B', sessions: 2, approvedHours: 9 },
      { volunteerUserId: 'v5', volunteer: 'Hà', workArea: 'Khu A', sessions: 2, approvedHours: 7 },
      { volunteerUserId: 'v6', volunteer: 'Khánh', workArea: 'Khu C', sessions: 1, approvedHours: 3 },
    ],
    totals: { volunteers: 6, sessions: 17, approvedHours: 62 },
    notes: [],
  },
  READINESS: {
    reportType: 'READINESS',
    parishId: 'p1',
    seasonId: 's1',
    generatedAt: '2026-10-30T10:00:00+00:00',
    generatedBy: 'u1',
    scope: 'PARISH',
    filters: { seasonId: 's1' },
    columns: [
      { key: 'workArea', label: 'Khu vực' },
      { key: 'status', label: 'Trạng thái' },
    ],
    rows: [{ workArea: 'Khu A', status: 'READY' }],
    totals: { workAreas: 4, ready: 3, needsCorrection: 1, failedMandatoryItems: 2 },
    notes: [],
  },
  FINANCE: {
    reportType: 'FINANCE',
    parishId: 'p1',
    seasonId: 's1',
    generatedAt: '2026-10-30T10:00:00+00:00',
    generatedBy: 'u1',
    scope: 'PARISH',
    filters: { seasonId: 's1' },
    columns: [
      { key: 'key', label: 'Khoản' },
      { key: 'amount', label: 'Số tiền', unit: 'VND' },
    ],
    rows: [
      { key: 'allocatedBudget', amount: 850_000_000 },
      { key: 'moneyDonations', amount: 30_000_000 },
    ],
    totals: {
      moneyIn: 880_000_000,
      selfPurchaseCost: 1_570_000,
      parishPurchaseCost: 5_650_000,
      netAmount: 872_780_000,
    },
    notes: [],
  },
}

const useReportDataMock = vi.fn()
const useSeasonRecognitionMock = vi.fn<() => { data: RecognitionRankingDto | undefined }>()

vi.mock('@/features/season/api', () => ({
  useSeasons: () => ({ data: [{ id: 's1', name: 'Mùa Giáng sinh 2026' }] }),
}))

vi.mock('@/features/areas/api', () => ({
  useScopedAreas: () => ({
    data: [
      { id: 'area-1', name: 'Khu Hang đá' },
      { id: 'area-2', name: 'Khu Cây thông' },
    ],
  }),
}))

vi.mock('@/features/recognition/api', () => ({
  useSeasonRecognition: () => useSeasonRecognitionMock(),
}))

vi.mock('../api', () => ({
  useReportData: (params: ReportQuery) => useReportDataMock(params),
  useCreateReportExport: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useReportExportJob: () => ({ data: undefined }),
  downloadReportExport: vi.fn(),
}))

function mountPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <ReportPage />
      </ToastProvider>
    </QueryClientProvider>,
  )
}

beforeEach(async () => {
  await i18n.changeLanguage('vi')
  useReportDataMock.mockReset()
  useReportDataMock.mockImplementation((params: ReportQuery) => ({
    data: mockReports[params.type],
    isPending: false,
    isError: false,
    refetch: vi.fn(),
  }))
  useSeasonRecognitionMock.mockReturnValue({ data: undefined })
})

test('render động theo columns/rows/totals của ReportDataDto và chart TASKS', async () => {
  mountPage()

  expect(await screen.findByText('Xây nền hang đá')).toBeDefined()
  expect(screen.getByText('Lắp đèn')).toBeDefined()
  expect(screen.getAllByText('Nhiệm vụ').length).toBeGreaterThan(0)
  expect(screen.getByText('Giờ (h)')).toBeDefined()
  expect(screen.getByText('Số liệu tính đến hết mùa.')).toBeDefined()
  expect(screen.getByText('Tổng')).toBeDefined()
  expect(screen.getByText('14')).toBeDefined()

  expect(document.getElementById('report-chart-task-status')).not.toBeNull()
  const taskStatusCard = document.getElementById('report-chart-task-status')!
  expect(within(taskStatusCard).getByText('6 / 10 nhiệm vụ')).toBeDefined()
  expect(within(taskStatusCard).getByText('4 / 10 còn lại')).toBeDefined()
  expect(screen.getByText('Không')).toBeDefined()
  expect(screen.getByText('Có')).toBeDefined()
  expect(screen.queryByText('false')).toBeNull()
  expect(screen.queryByText('true')).toBeNull()

  const completionCard = document.getElementById('report-chart-completion')
  expect(completionCard).not.toBeNull()
  expect(within(completionCard!).getByText('60%')).toBeDefined()
})

test('render chart MATERIALS từ totals (KPI 3 + PercentRing tỉ lệ đã đủ)', async () => {
  mountPage()
  fireEvent.click(screen.getByRole('button', { name: 'Vật tư' }))

  const kpi = await screen.findByText('Dòng vật tư')
  expect(kpi).toBeDefined()
  const kpiBox = document.getElementById('report-chart-materials-kpi')!
  expect(within(kpiBox).getByText('10')).toBeDefined()
  expect(within(kpiBox).getByText('3')).toBeDefined()
  expect(within(kpiBox).getByText('4')).toBeDefined()

  const ringCard = document.getElementById('report-chart-materials-sufficiency')!
  expect(ringCard).not.toBeNull()
  expect(within(ringCard).getByText('70%')).toBeDefined()
  expect(within(ringCard).getByText('7 / 10 dòng đủ')).toBeDefined()
  expect(within(ringCard).getByText('Đã đủ')).toBeDefined()
  expect(within(ringCard).getByText('Còn thiếu')).toBeDefined()
  expect(within(ringCard).queryByText('Kho tổng')).toBeNull()
})

test('render chart PURCHASES từ totals (KPI 4 + PercentRing chi thực tế / dự toán)', async () => {
  mountPage()
  fireEvent.click(screen.getByRole('button', { name: 'Mua hàng' }))

  expect(await screen.findByText('Yêu cầu mua')).toBeDefined()
  const kpiBox = document.getElementById('report-chart-purchases-kpi')!
  expect(within(kpiBox).getByText('8')).toBeDefined()
  expect(within(kpiBox).getByText('2')).toBeDefined()
  expect(within(kpiBox).getByText('1')).toBeDefined()
  expect(within(kpiBox).getByText('50tr')).toBeDefined()
  expect(within(kpiBox).getByText('50.000.000 ₫')).toBeDefined()

  const ringCard = document.getElementById('report-chart-purchases-budget')!
  expect(within(ringCard).getByText('25%')).toBeDefined()
  expect(within(ringCard).getByText('200.000.000 ₫')).toBeDefined()
})

test('render chart CONTRIBUTIONS chỉ gồm KPI 4 và không trộn đơn vị vào vòng/thanh', async () => {
  mountPage()
  fireEvent.click(screen.getByRole('button', { name: 'Quyên góp' }))

  expect(await screen.findByText('Lượt quyên góp')).toBeDefined()
  const kpiBox = document.getElementById('report-chart-contributions-kpi')!
  expect(within(kpiBox).getByText('12')).toBeDefined()
  expect(within(kpiBox).getByText('3')).toBeDefined()
  expect(within(kpiBox).getByText('12tr')).toBeDefined()
  expect(within(kpiBox).getByText('45')).toBeDefined()

  expect(document.getElementById('report-charts-contributions')?.querySelector('svg')).toBeNull()
})

test('render chart ATTENDANCE với KPI 3 và top 5 tình nguyện viên gộp từ rows', async () => {
  mountPage()
  fireEvent.click(screen.getByRole('button', { name: 'Chấm công' }))

  expect(await screen.findByText('Tình nguyện viên')).toBeDefined()
  const kpiBox = document.getElementById('report-chart-attendance-kpi')!
  expect(within(kpiBox).getByText('6')).toBeDefined()
  expect(within(kpiBox).getByText('17')).toBeDefined()
  expect(within(kpiBox).getByText('62 h')).toBeDefined()

  const topCard = document.getElementById('report-chart-attendance-top')!
  // An xuất hiện ở 2 khu (10 + 8 = 18 h), Khánh (3 h) đứng thứ 6 nên không lọt top 5.
  expect(within(topCard).getByText('18 h')).toBeDefined()
  expect(within(topCard).getByText('14 h')).toBeDefined()
  expect(within(topCard).getByText('11 h')).toBeDefined()
  expect(within(topCard).getByText('9 h')).toBeDefined()
  expect(within(topCard).getByText('7 h')).toBeDefined()
  expect(within(topCard).queryByText('Khánh')).toBeNull()
})

test('render chart READINESS từ totals (KPI 3 + PercentRing ready/workAreas)', async () => {
  mountPage()
  fireEvent.click(screen.getByRole('button', { name: 'Sẵn sàng' }))

  expect(await screen.findByText('Tỉ lệ khu vực sẵn sàng')).toBeDefined()
  const kpiBox = document.getElementById('report-chart-readiness-kpi')!
  expect(within(kpiBox).getByText('Khu vực')).toBeDefined()
  expect(within(kpiBox).getByText('4')).toBeDefined()
  expect(within(kpiBox).getByText('3')).toBeDefined()
  expect(within(kpiBox).getByText('1')).toBeDefined()
  expect(within(kpiBox).getByText('2 mục bắt buộc chưa đạt')).toBeDefined()

  const ringCard = document.getElementById('report-chart-readiness-ratio')!
  expect(within(ringCard).getByText('75%')).toBeDefined()
})

test('đổi bộ lọc khu vực truyền workAreaId mới và cập nhật chart theo dữ liệu trả về', async () => {
  useReportDataMock.mockImplementation((params: ReportQuery) => {
    if (params.type === 'READINESS' && params.workAreaId === 'area-1') {
      return {
        data: {
          ...mockReports.READINESS,
          totals: { workAreas: 1, ready: 1, needsCorrection: 0, failedMandatoryItems: 0 },
        },
        isPending: false,
        isError: false,
        refetch: vi.fn(),
      }
    }
    return {
      data: mockReports[params.type],
      isPending: false,
      isError: false,
      refetch: vi.fn(),
    }
  })

  mountPage()
  fireEvent.click(screen.getByRole('button', { name: 'Sẵn sàng' }))
  expect(within(document.getElementById('report-chart-readiness-ratio')!).getByText('75%')).toBeDefined()

  fireEvent.change(screen.getByLabelText('Khu vực'), { target: { value: 'area-1' } })
  expect(within(document.getElementById('report-chart-readiness-ratio')!).getByText('100%')).toBeDefined()
})

test('không vỡ giao diện khi recognition ranking rỗng', () => {
  useSeasonRecognitionMock.mockReturnValue({
    data: {
      seasonId: 's1',
      parishId: 'p1',
      totalPoints: 0,
      contributions: 0,
      externalDonorContributions: 0,
      contributors: 0,
      ranking: [],
      generatedAt: '2026-10-30T10:00:00+00:00',
    },
  })

  mountPage()
  expect(screen.queryByText('Bảng vinh danh theo điểm')).toBeNull()
})
