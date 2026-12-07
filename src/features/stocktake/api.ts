// Kiểm kê vật tư (F-RES-22) — Resource: chụp tồn hệ thống + đếm thực tế + duyệt chênh lệch.
//   GET   /api/v1/stocktakes
//   POST  /api/v1/stocktakes                         (kho tổng: PARISH; khu: MO/PARISH)
//   PATCH /api/v1/stocktakes/{id}                    (lưu số đếm, DRAFT)
//   POST  /api/v1/stocktakes/{id}/submit
//   POST  /api/v1/stocktakes/{id}/approve            (PARISH, người duyệt ≠ người đếm)
//   POST  /api/v1/stocktakes/{id}/reject             (PARISH, bắt buộc lý do)
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, apiPaged } from '@/lib/api'

export type StocktakeStatus = 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'REJECTED'
export type StocktakeLocation = 'WORK_AREA' | 'PARISH_WAREHOUSE'

export interface StocktakeItemDto {
  id: string
  materialId: string
  materialCode: string
  materialName: string
  unit: string
  systemQuantity: number
  countedUsable: number | null
  countedDamaged: number
  countedLost: number
  variance: number
  varianceReason: string | null
}

export interface StocktakeDto {
  id: string
  parishId: string
  seasonId: string
  workAreaId: string | null
  workAreaName: string | null
  location: StocktakeLocation
  status: StocktakeStatus
  countedBy: string
  createdAt: string
  submittedAt: string | null
  approvedBy: string | null
  approvedAt: string | null
  selfApprovalReason: string | null
  rejectedBy: string | null
  rejectedAt: string | null
  rejectionReason: string | null
  note: string | null
  items: StocktakeItemDto[]
  version: number
}

export interface StocktakeQuery {
  seasonId?: string
  workAreaId?: string
  status?: StocktakeStatus
  page?: number
  size?: number
}

export interface StocktakeCountLinePayload {
  itemId: string
  countedUsable: number | null
  countedDamaged: number
  countedLost: number
  varianceReason: string | null
}

export const stocktakeKeys = {
  all: ['stocktakes'] as const,
  list: (params: Record<string, unknown>) => ['stocktakes', 'list', params] as const,
}

function buildQuery(params: Record<string, string | number | undefined>): string {
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') query.set(key, String(value))
  }
  const qs = query.toString()
  return qs ? `?${qs}` : ''
}

function unwrap<T>(response: { data?: T } | T): T {
  return (response as { data?: T }).data ?? (response as T)
}

export function useStocktakes(params: StocktakeQuery, options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: stocktakeKeys.list(params as unknown as Record<string, unknown>),
    queryFn: async () => {
      const res = await apiPaged<StocktakeDto>(
        `/api/v1/stocktakes${buildQuery({
          seasonId: params.seasonId,
          workAreaId: params.workAreaId,
          status: params.status,
          page: params.page,
          size: params.size,
        })}`,
      )
      return {
        data: res.data,
        page: res.page ?? {
          page: params.page ?? 1,
          size: params.size ?? 20,
          totalItems: res.data.length,
          totalPages: 1,
        },
      }
    },
    enabled: options.enabled ?? true,
  })
}

function useStocktakeMutation<TVariables>(
  mutationFn: (variables: TVariables) => Promise<StocktakeDto>,
) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn,
    onSuccess: (dto) => {
      void qc.invalidateQueries({ queryKey: stocktakeKeys.all })
      void qc.invalidateQueries({ queryKey: ['inventory'] })
      void qc.invalidateQueries({ queryKey: ['material-history'] })
      void qc.invalidateQueries({ queryKey: ['parish-warehouse'] })
      if (dto?.seasonId) {
        void qc.invalidateQueries({ queryKey: ['reports'] })
      }
    },
  })
}

/** Mở phiên kiểm kê: workAreaId rỗng = kho tổng giáo xứ. */
export function useOpenStocktake() {
  return useStocktakeMutation((payload: { seasonId: string; workAreaId?: string | null; note?: string | null }) =>
    api<{ data?: StocktakeDto } | StocktakeDto>('/api/v1/stocktakes', {
      method: 'POST',
      body: JSON.stringify(payload),
    }).then(unwrap),
  )
}

export function useUpdateStocktakeCounts() {
  return useStocktakeMutation(
    (payload: { stocktakeId: string; version: number; items: StocktakeCountLinePayload[] }) =>
      api<{ data?: StocktakeDto } | StocktakeDto>(`/api/v1/stocktakes/${payload.stocktakeId}`, {
        method: 'PATCH',
        headers: { 'If-Match': `"${payload.version}"` },
        body: JSON.stringify({ version: payload.version, items: payload.items }),
      }).then(unwrap),
  )
}

export function useSubmitStocktake() {
  return useStocktakeMutation((payload: { stocktakeId: string; version: number }) =>
    api<{ data?: StocktakeDto } | StocktakeDto>(`/api/v1/stocktakes/${payload.stocktakeId}/submit`, {
      method: 'POST',
      headers: { 'If-Match': `"${payload.version}"` },
      body: JSON.stringify({ version: payload.version }),
    }).then(unwrap),
  )
}

/**
 * 07/12/2026 — "Lưu thật" phiên kiểm kê kho tổng: khoá số bản nháp + ghi điều chỉnh thừa/thiếu vào sổ kho.
 * Không còn bước "gửi duyệt → người thứ hai duyệt" cho kho tổng.
 *   POST /api/v1/stocktakes/{id}/finalize
 */
export function useFinalizeStocktake() {
  return useStocktakeMutation((payload: { stocktakeId: string; version: number }) =>
    api<{ data?: StocktakeDto } | StocktakeDto>(`/api/v1/stocktakes/${payload.stocktakeId}/finalize`, {
      method: 'POST',
      headers: { 'If-Match': `"${payload.version}"` },
      body: JSON.stringify({ version: payload.version }),
    }).then(unwrap),
  )
}

export function useApproveStocktake() {
  return useStocktakeMutation(
    (payload: { stocktakeId: string; version: number; selfApprovalReason?: string | null }) =>
      api<{ data?: StocktakeDto } | StocktakeDto>(
        `/api/v1/stocktakes/${payload.stocktakeId}/approve`,
        {
          method: 'POST',
          headers: { 'If-Match': `"${payload.version}"` },
          body: JSON.stringify({
            version: payload.version,
            selfApprovalReason: payload.selfApprovalReason ?? null,
          }),
        },
      ).then(unwrap),
  )
}

/**
 * P2-4: thêm vật tư “ngoài sổ” (tồn hệ thống 0) vào phiên kiểm kê đang DRAFT — hàng có thực nhưng chưa có trong sổ.
 *   POST /api/v1/stocktakes/{id}/items
 */
export function useAddStocktakeItem() {
  return useStocktakeMutation((payload: { stocktakeId: string; version: number; materialId: string }) =>
    api<{ data?: StocktakeDto } | StocktakeDto>(`/api/v1/stocktakes/${payload.stocktakeId}/items`, {
      method: 'POST',
      headers: { 'If-Match': `"${payload.version}"` },
      body: JSON.stringify({ version: payload.version, materialId: payload.materialId }),
    }).then(unwrap),
  )
}

export function useRejectStocktake() {  return useStocktakeMutation((payload: { stocktakeId: string; version: number; reason: string }) =>
    api<{ data?: StocktakeDto } | StocktakeDto>(`/api/v1/stocktakes/${payload.stocktakeId}/reject`, {
      method: 'POST',
      headers: { 'If-Match': `"${payload.version}"` },
      body: JSON.stringify({ version: payload.version, reason: payload.reason }),
    }).then(unwrap),
  )
}
