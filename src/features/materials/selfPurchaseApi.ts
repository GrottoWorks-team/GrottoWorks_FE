// Vật tư "người khác tự mua" (26/11/2026): MO ghi nhận hàng mua ngoài luồng
// purchase request. BE: POST /api/v1/work-areas/{id}/self-purchases,
// GET /api/v1/self-purchases?workAreaId|seasonId. Kho khu tăng ngay; tiền +
// hoá đơn lưu riêng để báo cáo tài chính không lẫn với quyên góp.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/api'

export interface SelfPurchaseLineDto {
  materialId: string
  materialCode: string
  materialName: string
  unit: string
  quantity: number
  unitPrice: number
  totalPrice: number
}

export type SelfPurchaseStatus = 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED'

export interface SelfPurchaseReceiptDto {
  id: string
  workAreaId: string
  seasonId: string
  taskId?: string | null
  source?: string
  buyerName: string
  supplierName?: string | null
  purchaseDate: string
  totalCost: number
  invoiceFileIds: string[]
  note?: string | null
  recordedBy: string
  createdAt: string
  items: SelfPurchaseLineDto[]
  /** 02/12/2026: MO nhập → PARISH duyệt chi thì sổ quỹ mới ghi bút toán Chi. */
  status?: SelfPurchaseStatus
  payeeUserId?: string | null
  approvedBy?: string | null
  decidedAt?: string | null
  decisionNote?: string | null
}

export interface SelfPurchaseFilter {
  workAreaId?: string
  seasonId?: string
  parishId?: string
  size?: number
}

export interface RecordSelfPurchaseInput {
  workAreaId: string
  buyerName: string
  supplierName?: string | null
  purchaseDate?: string | null
  items: { materialId: string; quantity: number; unitPrice: number }[]
  invoiceFileIds: string[]
  note?: string | null
}

export interface RecordTaskLeaderReimbursementInput extends Omit<RecordSelfPurchaseInput, 'workAreaId'> {
  taskId: string
  /** 08/12/2026: người nhận tiền hoàn — trưởng nhóm hoặc TNV đã bỏ tiền mua. */
  payeeUserId?: string | null
}

function queryString(params: SelfPurchaseFilter): string {
  const search = new URLSearchParams()
  if (params.workAreaId) search.set('workAreaId', params.workAreaId)
  if (params.seasonId) search.set('seasonId', params.seasonId)
  if (params.parishId) search.set('parishId', params.parishId)
  if (params.size) search.set('size', String(params.size))
  const qs = search.toString()
  return qs ? `?${qs}` : ''
}

const keys = {
  list: (params: SelfPurchaseFilter) => ['selfPurchases', params] as const,
}

export function useSelfPurchases(params: SelfPurchaseFilter, options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: keys.list(params),
    queryFn: () => api<SelfPurchaseReceiptDto[]>(`/api/v1/self-purchases${queryString(params)}`),
    enabled: options.enabled ?? Boolean(params.workAreaId || params.seasonId),
  })
}

export function useRecordSelfPurchase() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ workAreaId, ...body }: RecordSelfPurchaseInput) =>
      api<SelfPurchaseReceiptDto>(`/api/v1/work-areas/${workAreaId}/self-purchases`, {
        method: 'POST',
        body: JSON.stringify({
          buyerName: body.buyerName,
          supplierName: body.supplierName || null,
          purchaseDate: body.purchaseDate || null,
          items: body.items,
          invoices: body.invoiceFileIds.map((id) => ({ id })),
          note: body.note || null,
        }),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['selfPurchases'] })
      void qc.invalidateQueries({ queryKey: ['inventory'] })
      void qc.invalidateQueries({ queryKey: ['workAreaShortages'] })
    },
  })
}

/** MO records the leader's task expense; approval by PARISH is what posts the expense. */
export function useRecordTaskLeaderReimbursement() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ taskId, ...body }: RecordTaskLeaderReimbursementInput) =>
      api<SelfPurchaseReceiptDto>(`/api/v1/tasks/${taskId}/reimbursements`, {
        method: 'POST',
        body: JSON.stringify({
          buyerName: body.buyerName,
          supplierName: body.supplierName || null,
          purchaseDate: body.purchaseDate || null,
          items: body.items,
          invoices: body.invoiceFileIds.map((id) => ({ id })),
          note: body.note || null,
          payeeUserId: body.payeeUserId || null,
        }),
      }),
    onSuccess: (_receipt, input) => {
      void qc.invalidateQueries({ queryKey: ['selfPurchases'] })
      void qc.invalidateQueries({ queryKey: ['material-report-lines', input.taskId] })
    },
  })
}

/** 02/12/2026: PARISH duyệt chi phiếu hoàn tiền (duyệt → Reporting ghi bút toán Chi). */
export function useDecideSelfPurchase() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, approve, note }: { id: string; approve: boolean; note?: string | null }) =>
      api<SelfPurchaseReceiptDto>(`/api/v1/self-purchases/${id}/${approve ? 'approve' : 'reject'}`, {
        method: 'POST',
        body: JSON.stringify({ note: note || null }),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['selfPurchases'] })
      void qc.invalidateQueries({ queryKey: ['fund-ledger'] })
    },
  })
}
