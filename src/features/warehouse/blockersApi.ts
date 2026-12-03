// “Còn vướng gì” trước khi trả vật tư/duyệt kiểm kê (P2-5) — Resource
//   GET /api/v1/work-areas/{id}/stock-blockers
// Trả về từng vật tư còn bị phân bổ cho việc chưa nghiệm thu (nên không trả về kho tổng được).
import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api'

export interface StockBlockerTaskDto {
  taskId: string
  taskName: string | null
  allocatedQuantity: number
}

export interface StockBlockerDto {
  materialId: string
  code: string
  name: string
  unit: string
  required: number
  confirmedAvailable: number
  allocated: number
  unallocated: number
  tasks: StockBlockerTaskDto[]
}

export const stockBlockerKeys = {
  byArea: (workAreaId: string) => ['stock-blockers', workAreaId] as const,
}

export function useStockBlockers(workAreaId?: string, enabled = true) {
  return useQuery({
    queryKey: stockBlockerKeys.byArea(workAreaId ?? ''),
    queryFn: () =>
      api<StockBlockerDto[] | { data?: StockBlockerDto[] }>(
        `/api/v1/work-areas/${workAreaId}/stock-blockers`,
      ).then((res) => (Array.isArray(res) ? res : (res.data ?? []))),
    enabled: Boolean(workAreaId) && enabled,
    retry: false,
  })
}
