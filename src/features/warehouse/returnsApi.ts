import { useWarehouseScope } from './scope'
// Phiếu trả vật tư về kho tổng (F-RES-23) — khu → kho tổng cuối mùa.
//   GET  /api/v1/parish-returns
//   POST /api/v1/parish-returns                      (MO của khu hoặc PARISH)
//   POST /api/v1/parish-returns/{id}/confirm-receipt (PARISH, chỉ usable vào kho)
//   POST /api/v1/parish-returns/{id}/cancel          (PARISH/MO, trả hàng về khu)
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, apiPaged } from '@/lib/api'
import { parishWarehouseKeys } from './api'

export type ParishReturnStatus = 'IN_TRANSIT' | 'RECEIVED' | 'CANCELLED'

export interface ParishReturnItemDto {
  id: string
  materialId: string
  materialCode: string
  materialName: string
  unit: string
  returnedQuantity: number
  receivedUsableQuantity: number | null
  receivedUnusableQuantity: number | null
}

export interface ParishReturnDto {
  id: string
  parishId: string
  seasonId: string
  sourceWorkAreaId: string
  sourceWorkAreaName: string
  status: ParishReturnStatus
  issuedBy: string
  issuedAt: string
  receivedConfirmedBy: string | null
  receivedConfirmedAt: string | null
  note: string | null
  cancelReason: string | null
  items: ParishReturnItemDto[]
  version: number
}

export interface ParishReturnQuery {
  seasonId?: string
  workAreaId?: string
  status?: ParishReturnStatus
  page?: number
  size?: number
}

export const parishReturnKeys = {
  all: ['parish-returns'] as const,
  list: (params: Record<string, unknown>) => ['parish-returns', 'list', params] as const,
}

function buildQuery(params: Record<string, string | number | null | undefined>): string {
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') query.set(key, String(value))
  }
  const qs = query.toString()
  return qs ? `?${qs}` : ''
}

function unwrap<T>(response: { data?: T } | T): T {
  return (response as { data?: T }).data ?? (response as T)
}

export function useParishReturns(params: ParishReturnQuery, options: { enabled?: boolean } = {}) {
  const scope = useWarehouseScope()
  return useQuery({
    queryKey: [...parishReturnKeys.list(params as unknown as Record<string, unknown>), ...scope.key],
    queryFn: async () => {
      const res = await apiPaged<ParishReturnDto>(
        `/api/v1/${scope.prefix}-returns${buildQuery({
          communityId: scope.communityId,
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

function useReturnMutation<TVariables>(mutationFn: (variables: TVariables) => Promise<ParishReturnDto>) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: parishReturnKeys.all })
      void qc.invalidateQueries({ queryKey: parishWarehouseKeys.all })
      void qc.invalidateQueries({ queryKey: ['inventory'] })
      void qc.invalidateQueries({ queryKey: ['material-history'] })
    },
  })
}

export function useCreateParishReturn() {
  const scope = useWarehouseScope()
  return useReturnMutation(
    (payload: { seasonId: string; sourceWorkAreaId: string; items: { materialId: string; quantity: number }[]; note?: string | null }) =>
      api<{ data?: ParishReturnDto } | ParishReturnDto>(`/api/v1/${scope.prefix}-returns`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }).then(unwrap),
  )
}

export function useConfirmParishReturn() {
  const scope = useWarehouseScope()
  return useReturnMutation(
    (payload: {
      parishReturnId: string
      version: number
      items: { itemId: string; usableQuantity: number; unusableQuantity: number }[]
      note?: string | null
    }) =>
      api<{ data?: ParishReturnDto } | ParishReturnDto>(
        `/api/v1/${scope.prefix}-returns/${payload.parishReturnId}/confirm-receipt`,
        {
          method: 'POST',
          headers: { 'If-Match': `"${payload.version}"` },
          body: JSON.stringify({ version: payload.version, items: payload.items, note: payload.note ?? null }),
        },
      ).then(unwrap),
  )
}

export function useCancelParishReturn() {
  const scope = useWarehouseScope()
  return useReturnMutation((payload: { parishReturnId: string; version: number; reason: string }) =>
    api<{ data?: ParishReturnDto } | ParishReturnDto>(`/api/v1/${scope.prefix}-returns/${payload.parishReturnId}/cancel`, {
      method: 'POST',
      headers: { 'If-Match': `"${payload.version}"` },
      body: JSON.stringify({ version: payload.version, reason: payload.reason }),
    }).then(unwrap),
  )
}
