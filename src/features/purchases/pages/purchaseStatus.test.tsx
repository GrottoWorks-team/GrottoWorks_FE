// Hồi quy 12/11/2026: BE trả `PurchaseRequestStatus.Planning` → JSON "PLANNING" (BA R-12: không có DRAFT).
// FE từng so sánh 'DRAFT' nên trang chi tiết không hiện nút "Gửi duyệt" cho MO.
// Test này khoá hợp đồng: dữ liệu PLANNING ⇒ có nút Gửi duyệt; bộ lọc gửi đúng "PLANNING" lên BE.
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ToastProvider } from '@/components/ui/toast'
import PurchaseDetailPage from './PurchaseDetailPage'
import PurchaseListPage from './PurchaseListPage'
import CommitteeApprovalPage from './CommitteeApprovalPage'
import type { PurchaseRequestDto } from '../api'

const request: PurchaseRequestDto = {
  id: 'da3cf4fd-90d9-486e-b4aa-50ca8e624103',
  workAreaId: 'area-1',
  workAreaName: 'Hang đá trung tâm',
  seasonId: 'season-1',
  requestedBy: 'user-1',
  reason: 'thiếu',
  status: 'PLANNING',
  items: [
    {
      id: 'item-1',
      materialId: 'mat-1',
      materialCode: 'VAT-002',
      materialName: 'Bóng đèn LED 9W',
      unit: 'bóng',
      requestedQuantity: 10,
      estimatedCost: 200000,
      note: null,
      shortageOverrideReason: null,
    },
  ],
  estimatedTotal: { amount: 200000, currency: 'VND' },
  approvedBy: null,
  decisionNote: null,
  approvedAt: null,
  rejectedAt: null,
  createdAt: '2026-11-12T22:49:00+07:00',
  updatedAt: null,
  version: 6186,
  purchases: [],
}

const authState = vi.hoisted(() => ({ user: { id: 'mo-1', role: 'MO', communityId: undefined as string | undefined }, locked: false }))
const approveMutate = vi.fn().mockResolvedValue(undefined)
const rejectMutate = vi.fn().mockResolvedValue(undefined)
const cancelMutate = vi.fn().mockResolvedValue(undefined)
const sendMutate = vi.fn().mockResolvedValue(undefined)
const listFilter = vi.fn()
const seasonCtx = { seasonId: 'season-9', season: null, seasons: [], selectSeason: vi.fn(), isPending: false }

vi.mock('@/features/season/season-context', () => ({
  useSeasonContext: () => seasonCtx,
  useSeasonLocked: () => authState.locked,
  SeasonSelect: () => null,
}))

vi.mock('@/lib/auth', () => ({
  useAuth: () => ({ user: authState.user, isPending: false }),
}))

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom')
  return { ...actual, useNavigate: () => vi.fn(), useParams: () => ({ id: request.id }) }
})

vi.mock('../api', async () => {
  const actual = await vi.importActual<typeof import('../api')>('../api')
  return {
    ...actual,
    usePurchaseRequest: () => ({ data: request, isPending: false }),
    usePurchaseRequestHistory: () => ({ data: [], isPending: false }),
    usePurchaseRequests: (filter: unknown) => {
      listFilter(filter)
      return { data: [request], isPending: false }
    },
    useApproveRequest: () => ({ mutateAsync: approveMutate, isPending: false }),
    useRejectRequest: () => ({ mutateAsync: rejectMutate, isPending: false }),
    useCancelRequest: () => ({ mutateAsync: cancelMutate, isPending: false }),
    useSendForApproval: () => ({ mutateAsync: sendMutate, isPending: false }),
    useUpdatePurchaseRequest: () => ({ mutateAsync: vi.fn(), isPending: false }),
  }
})

const wrap = (ui: React.ReactElement) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <MemoryRouter>{ui}</MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  )
}

describe('purchase request status PLANNING', () => {
  test('chi tiết: MO thấy nút Gửi duyệt khi yêu cầu đang PLANNING', async () => {
    wrap(<PurchaseDetailPage />)
    const submit = await screen.findByRole('button', { name: /Gửi duyệt/i })
    expect(submit.hasAttribute('disabled')).toBe(false)

    // BR-27: bấm Gửi duyệt mở dialog xác nhận lý do; lý do đã có sẵn nên không PATCH.
    await userEvent.click(submit)
    const confirm = document.getElementById('btn-confirm-submit-purchase-request')
    expect(confirm).not.toBeNull()
    expect((confirm as HTMLButtonElement).hasAttribute('disabled')).toBe(false)

    await userEvent.click(confirm as HTMLElement)
    await waitFor(() => expect(sendMutate).toHaveBeenCalledWith({ requestId: request.id, version: 6186 }))
  })

  test('danh sách: bộ lọc trạng thái dùng PLANNING và dòng PLANNING có nút Gửi duyệt', async () => {
    wrap(<PurchaseListPage />)
    // Nhãn "Đang chuẩn bị" xuất hiện ở thẻ thống kê, badge và option lọc.
    expect((await screen.findAllByText('Đang chuẩn bị')).length).toBeGreaterThan(0)

    const planningOption = Array.from(document.querySelectorAll('option')).find(
      (option) => option.value === 'PLANNING',
    )
    expect(planningOption?.textContent).toBe('Đang chuẩn bị')

    expect(screen.getAllByRole('button', { name: /Gửi duyệt/i }).length).toBeGreaterThan(0)
    expect(listFilter).toHaveBeenCalled()
    // 03/12/2026: danh sách phải gửi mùa đang chọn lên BE (trước đây thiếu ⇒ lọt mùa cũ).
    expect(listFilter).toHaveBeenCalledWith(expect.objectContaining({ seasonId: 'season-9' }))
  })
})


beforeEach(() => {
  authState.user = { id: 'mo-1', role: 'MO', communityId: undefined }
  authState.locked = false
  request.status = 'PLANNING'
  request.communityId = null
  vi.clearAllMocks()
})

test.each([
  ['COMMUNITY', 'c1', 'c1', true],
  ['COMMUNITY', 'c1', 'c2', false],
  ['COMMUNITY', 'c1', null, false],
  ['PARISH', undefined, null, true],
  ['PARISH', undefined, 'c1', false],
  ['LEADER', 'c1', 'c1', false],
  ['MO', 'c1', 'c1', false],
  ['ADMIN', undefined, null, false],
] as const)('detail: %s with membership %s may decide area scope %s = %s', async (role, membership, areaCommunity, allowed) => {
  authState.user = { id: 'manager', role, communityId: membership }
  request.status = 'PENDING_APPROVAL'
  request.communityId = areaCommunity
  wrap(<PurchaseDetailPage />)
  const button = screen.queryByRole('button', { name: 'Duyệt yêu cầu' })
  expect(Boolean(button)).toBe(allowed)
  expect(Boolean(screen.queryByRole('button', { name: 'Từ chối yêu cầu' }))).toBe(allowed)
  if (button) {
    await userEvent.click(button)
    await userEvent.click(screen.getByRole('button', { name: 'Xác nhận' }))
    await waitFor(() => expect(approveMutate).toHaveBeenCalledWith(expect.objectContaining({ requestId: request.id, version: request.version })))
  }
})

test('community list opens approval and rejection for an owned request and links to community detail', async () => {
  authState.user = { id: 'manager', role: 'COMMUNITY', communityId: 'c1' }
  request.status = 'PENDING_APPROVAL'
  request.communityId = 'c1'
  wrap(<CommitteeApprovalPage />)
  expect(screen.getByRole('link', { name: 'Chi tiết' }).getAttribute('href')).toBe('/community-coordinator/purchases/' + request.id)
  await userEvent.click(screen.getByRole('button', { name: 'Duyệt' }))
  await userEvent.click(document.getElementById('btn-confirm-approve')!)
  await waitFor(() => expect(approveMutate).toHaveBeenCalled())
  await userEvent.click(screen.getByRole('button', { name: 'Từ chối' }))
  await userEvent.type(document.getElementById('reject-reason')!, 'Đã đủ vật tư')
  await userEvent.click(document.getElementById('btn-confirm-reject')!)
  await waitFor(() => expect(rejectMutate).toHaveBeenCalledWith({ requestId: request.id, version: request.version, reason: 'Đã đủ vật tư' }))
})

test.each(['self', 'closed'] as const)('community approval stays blocked for %s', (condition) => {
  authState.user = { id: condition === 'self' ? request.requestedBy : 'manager', role: 'COMMUNITY', communityId: 'c1' }
  authState.locked = condition === 'closed'
  request.status = 'PENDING_APPROVAL'
  request.communityId = 'c1'
  wrap(<PurchaseDetailPage />)
  expect(screen.queryByRole('button', { name: 'Duyệt yêu cầu' })).toBeNull()
})


test.each(['PLANNING', 'PENDING_APPROVAL'] as const)('MO cancels %s from the detail page with confirmation and the current version', async (status) => {
  request.status = status
  const view = wrap(<PurchaseDetailPage />)
  await userEvent.click(screen.getByRole('button', { name: 'Huỷ yêu cầu' }))
  expect(cancelMutate).not.toHaveBeenCalled()
  await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Huỷ yêu cầu' }))
  await waitFor(() => expect(cancelMutate).toHaveBeenCalledWith({ requestId: request.id, version: request.version }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  request.status = 'CANCELLED'
  view.rerender(<QueryClientProvider client={new QueryClient()}><ToastProvider><MemoryRouter><PurchaseDetailPage /></MemoryRouter></ToastProvider></QueryClientProvider>)
  expect(screen.queryByRole('button', { name: 'Huỷ yêu cầu' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Gửi duyệt' })).toBeNull()
})

test.each(['PLANNING', 'PENDING_APPROVAL'] as const)('MO cancels %s directly from the list', async (status) => {
  request.status = status
  wrap(<PurchaseListPage />)
  expect(document.querySelector('option[value="CANCELLED"]')).not.toBeNull()
  await userEvent.click(screen.getByRole('button', { name: 'Huỷ yêu cầu' }))
  await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Huỷ yêu cầu' }))
  await waitFor(() => expect(cancelMutate).toHaveBeenCalledWith({ requestId: request.id, version: request.version }))
})

test.each(['APPROVED', 'BUYER_ASSIGNED', 'PURCHASED', 'PARTIALLY_RECEIVED', 'COMPLETED', 'REJECTED', 'CANCELLED'] as const)('MO cannot cancel a request with status %s', (status) => {
  request.status = status
  wrap(<PurchaseDetailPage />)
  expect(screen.queryByRole('button', { name: 'Huỷ yêu cầu' })).toBeNull()
})

test.each(['PARISH', 'COMMUNITY', 'LEADER', 'VOLUNTEER', 'ADMIN'])('%s has no cancel action', (role) => {
  authState.user.role = role
  request.status = 'PENDING_APPROVAL'
  wrap(<PurchaseDetailPage />)
  expect(screen.queryByRole('button', { name: 'Huỷ yêu cầu' })).toBeNull()
})

test('MO cannot cancel in a closed season', () => {
  authState.locked = true
  request.status = 'PENDING_APPROVAL'
  wrap(<PurchaseDetailPage />)
  expect(screen.queryByRole('button', { name: 'Huỷ yêu cầu' })).toBeNull()
})

test('failed cancellation keeps the confirmation open and reports the API error', async () => {
  cancelMutate.mockRejectedValueOnce(new Error('Yêu cầu vừa được duyệt. Vui lòng tải lại.'))
  wrap(<PurchaseDetailPage />)
  await userEvent.click(screen.getByRole('button', { name: 'Huỷ yêu cầu' }))
  await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Huỷ yêu cầu' }))
  expect(await screen.findByText('Yêu cầu vừa được duyệt. Vui lòng tải lại.')).toBeDefined()
  expect(screen.getByRole('dialog')).toBeDefined()
})
