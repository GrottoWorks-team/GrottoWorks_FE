// Báo cáo vật tư sau khi làm việc — Resource `/api/v1/tasks/{taskId}/material-reports`
//   GET  /tasks/{taskId}/material-reports            (LEADER, MO, VOLUNTEER)
//   POST /task-material-reports/{reportId}/verify    (MO)
//   POST /task-material-reports/{reportId}/request-revision (MO)
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/api'

export interface TaskMaterialReportItemDto {
  id: string
  materialAllocationItemId?: string | null
  selfPurchaseItemId?: string | null
  materialId: string
  materialCode?: string | null
  materialName: string
  unit?: string | null
  allocatedQuantity: number
  /** 09/12/2026: số còn thực sự ở hiện trường — trần của remaining + damaged + lost (việc thu dọn trừ phần đã trả dư). */
  reportableQuantity?: number
  reportedRemainingQuantity: number
  reportedDamagedQuantity: number
  reportedLostQuantity: number
  verifiedRemainingQuantity?: number | null
  verifiedDamagedQuantity?: number | null
  verifiedLostQuantity?: number | null
  /** BE trả `usedQuantity` = đã cấp − còn lại − hỏng − mất (chỉ có sau khi nghiệm thu). */
  usedQuantity?: number | null
  note?: string | null
}

export interface TaskMaterialReportDto {
  id: string
  taskId: string
  taskName: string
  /** 03/12/2026: WORK | PURCHASE | CORRECTIVE | DISMANTLE — để MO phân biệt báo cáo việc thường vs việc thu dọn. */
  taskType?: 'WORK' | 'PURCHASE' | 'CORRECTIVE' | 'DISMANTLE' | string
  workAreaId: string
  reportedBy: string
  verifiedBy?: string | null
  /** BE trả enum `SUBMITTED`/`VERIFIED`/`REVISION_REQUIRED`; giữ `PENDING` cho dữ liệu cũ. */
  status: 'SUBMITTED' | 'VERIFIED' | 'REVISION_REQUIRED' | 'PENDING' | string
  note?: string | null
  revisionReason?: string | null
  reportedAt: string
  verifiedAt?: string | null
  items: TaskMaterialReportItemDto[]
  version: number
}

export const materialReportKeys = {
  byTask: (taskId: string) => ['material-reports', taskId] as const,
  linesByTask: (taskId: string) => ['material-report-lines', taskId] as const,
}

/** Một dòng vật tư cấp phát hoặc mua trực tiếp cho task (`GET /tasks/{id}/material-allocations`). */
export interface TaskAllocationLineDto {
  materialAllocationItemId?: string | null
  selfPurchaseItemId?: string | null
  materialId: string
  materialCode: string
  materialName: string
  unit: string
  allocatedQuantity: number
  /** 09/12/2026: số còn ở hiện trường để đối chiếu (trần báo cáo); việc thu dọn nhỏ hơn số đã cấp. */
  reportableQuantity?: number
}

/**
 * Dòng vật tư phải khai trong báo cáo của một việc: vật tư đã cấp và mua trực tiếp cho task.
 * Việc **thu dọn cuối mùa** nhận toàn bộ dòng của các task trong khu; client không tự lọc lại.
 */
export function useTaskAllocationLines(taskId?: string, enabled = true) {
  return useQuery({
    queryKey: materialReportKeys.linesByTask(taskId ?? ''),
    queryFn: async () => {
      const res = await api<TaskAllocationLineDto[] | { data?: TaskAllocationLineDto[] }>(
        `/api/v1/tasks/${taskId}/material-allocations`,
      )
      return Array.isArray(res) ? res : (res.data ?? [])
    },
    enabled: Boolean(taskId) && enabled,
  })
}

export function useTaskMaterialReports(taskId?: string) {
  return useQuery({
    queryKey: materialReportKeys.byTask(taskId ?? ''),
    queryFn: async () => {
      const res = await api<TaskMaterialReportDto[] | { data?: TaskMaterialReportDto[] }>(
        `/api/v1/tasks/${taskId}/material-reports`,
      )
      return Array.isArray(res) ? res : (res.data ?? [])
    },
    enabled: Boolean(taskId),
  })
}

function useMaterialReportMutation<TVars, TResult>(fn: (vars: TVars) => Promise<TResult>) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: (result) => {
      const report = result as unknown as TaskMaterialReportDto | undefined
      if (report?.taskId) {
        void qc.invalidateQueries({ queryKey: materialReportKeys.byTask(report.taskId) })
      }
      void qc.invalidateQueries({ queryKey: ['material-reports'] })
      void qc.invalidateQueries({ queryKey: ['inventory'] })
      // 03/12/2026: báo cáo vật tư mở khoá nút nghiệm thu việc thu dọn → làm mới chi tiết việc.
      void qc.invalidateQueries({ queryKey: ['tasks'] })
    },
  })
}

export interface ReportedLineInput {
  materialAllocationItemId?: string
  selfPurchaseItemId?: string
  remainingQuantity: number
  damagedQuantity: number
  lostQuantity: number
  note?: string | null
}

/**
 * POST /tasks/{taskId}/material-reports — TNV của việc hoặc leader báo cáo sau khi việc xong.
 * MO nghiệm thu thì phần dư từ cấp phát và mua task mới nhập lại kho của khu.
 */
export function useSubmitMaterialReport() {
  return useMaterialReportMutation(
    ({ taskId, version, items, note }: {
      taskId: string
      version?: number
      items: ReportedLineInput[]
      note?: string | null
    }) =>
      api<TaskMaterialReportDto>(`/api/v1/tasks/${taskId}/material-reports`, {
        method: 'POST',
        headers: version === undefined ? {} : { 'If-Match': `"${version}"` },
        body: JSON.stringify({ items, note: note ?? null }),
      }),
  )
}

export interface VerifiedLineInput {
  reportItemId: string
  remainingQuantity: number
  damagedQuantity: number
  lostQuantity: number
}

/** POST /task-material-reports/{id}/verify (MO) — xác nhận số lượng thực tế. */
export function useVerifyMaterialReport() {
  return useMaterialReportMutation(
    ({ reportId, version, items }: { reportId: string; version: number; items: VerifiedLineInput[] }) =>
      api<TaskMaterialReportDto>(`/api/v1/task-material-reports/${reportId}/verify`, {
        method: 'POST',
        headers: { 'If-Match': `"${version}"` },
        body: JSON.stringify({ version, items }),
      }),
  )
}

/** POST /task-material-reports/{id}/request-revision (MO) — trả báo cáo để TNV sửa. */
export function useRequestMaterialReportRevision() {
  return useMaterialReportMutation(
    ({ reportId, version, reason }: { reportId: string; version: number; reason: string }) =>
      api<TaskMaterialReportDto>(`/api/v1/task-material-reports/${reportId}/request-revision`, {
        method: 'POST',
        headers: { 'If-Match': `"${version}"` },
        body: JSON.stringify({ version, reason }),
      }),
  )
}
