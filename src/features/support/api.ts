// Yêu cầu hỗ trợ chéo cộng đoàn — BE TaskExecution `/api/v1/support-requests`
// (chỉ có list / create / get / update). Chưa có publish, response, duyệt member
// hay chuyển vật tư → UI dừng ở trạng thái PLANNING và ghi chú rõ.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, apiPaged } from '@/lib/api'
import type {
  SupportRequest,
  SupportResponse,
  SupportResponseMaterial,
  SupportResponseMember,
  SupportType,
} from '@/types'

export const supportKeys = { all: ['supportRequests'] as const }

export interface SupportQuery {
  seasonId?: string
  workAreaId?: string
  supportType?: SupportType
  status?: string
  size?: number
  /** `false` để hoãn gọi (ví dụ khi người dùng chưa chọn khu vực). */
  enabled?: boolean
  /**
   * Trạng thái yêu cầu đổi ở TaskExecution sau khi MO nhận vật tư (service khác) nên client phải hỏi lại;
   * mặc định 5 giây để máy khác cũng thấy trạng thái mới mà không cần F5.
   */
  refetchInterval?: number | false
}

export function useSupportRequests(params?: SupportQuery) {
  return useQuery({
    queryKey: [...supportKeys.all, params ?? {}],
    queryFn: async () => {
      const res = await apiPaged<SupportRequest>(`/api/v1/support-requests?${buildSupportRequestQuery(params)}`)
      return res.data
    },
    enabled: params?.enabled ?? true,
    refetchInterval: params?.refetchInterval ?? 5000,
  })
}

/**
 * Dựng query string cho `GET /support-requests`. Tách riêng để test được: mỗi màn hình
 * PHẢI truyền `seasonId` của mùa đang chọn, nếu không BE trả yêu cầu của MỌI mùa
 * (bug 07/12/2026: danh sách hiện cả yêu cầu 2022–2024 trong khi đang xem 2025).
 */
export function buildSupportRequestQuery(params?: SupportQuery): string {
  const q = new URLSearchParams({ size: String(params?.size ?? 100) })
  if (params?.seasonId) q.set('seasonId', params.seasonId)
  if (params?.workAreaId) q.set('workAreaId', params.workAreaId)
  if (params?.supportType) q.set('supportType', params.supportType)
  if (params?.status) q.set('status', params.status)
  return q.toString()
}

export function useSupportRequest(id?: string) {
  return useQuery({
    queryKey: [...supportKeys.all, 'detail', id ?? ''],
    queryFn: () => api<SupportRequest>(`/api/v1/support-requests/${id}`),
    enabled: Boolean(id),
  })
}

export interface SupportPositionDraft {
  name: string
  requiredVolunteerCount: number
  note?: string
  /** BE yêu cầu gắn task trước khi publish (SUPPORT_POSITION_TASK_REQUIRED). */
  taskId?: string
}

export interface SupportMaterialDraft {
  materialId: string
  requiredQuantity: number
  note?: string
}

export interface CreateSupportInput {
  seasonId: string
  workAreaId: string
  supportType: SupportType
  description?: string
  deadline?: string
  positions: SupportPositionDraft[]
  materials: SupportMaterialDraft[]
}

function payload(input: CreateSupportInput) {
  return {
    seasonId: input.seasonId,
    workAreaId: input.workAreaId,
    supportType: input.supportType,
    description: input.description || null,
    deadline: input.deadline || null,
    positions: input.positions.map((p) => ({
      name: p.name,
      requiredVolunteerCount: p.requiredVolunteerCount,
      note: p.note || null,
      skills: [],
      taskId: p.taskId || null,
    })),
    materials: input.materials.map((m) => ({
      materialId: m.materialId,
      requiredQuantity: m.requiredQuantity,
      note: m.note || null,
    })),
  }
}

export function useCreateSupportRequest() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: CreateSupportInput) =>
      api<SupportRequest>('/api/v1/support-requests', {
        method: 'POST',
        body: JSON.stringify(payload(input)),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: supportKeys.all }),
  })
}

/** POST /support-requests/{id}/responses (MO/VOLUNTEER) — đề nghị chuyển vật tư từ khu nguồn. */
export function useRespondMaterialSupport() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({
      requestId,
      sourceWorkAreaId,
      items,
      note,
    }: {
      requestId: string
      sourceWorkAreaId: string
      items: { requestMaterialId: string; offeredQuantity: number; note?: string }[]
      note?: string
    }) =>
      api<SupportResponse>(`/api/v1/support-requests/${requestId}/responses`, {
        method: 'POST',
        body: JSON.stringify({
          respondingCommunityId: null,
          members: [],
          materials: items.map((item) => ({
            requestMaterialId: item.requestMaterialId,
            sourceWorkAreaId,
            offeredQuantity: item.offeredQuantity,
            note: item.note || null,
          })),
          note: note || null,
        }),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: supportKeys.all }),
  })
}

export interface PendingSourceOffer {
  requestId: string
  itemId: string
  sourceWorkAreaId: string
  targetWorkAreaId: string
  materialId: string
  offeredQuantity: number
  note?: string | null
  version: number
  offeredAt: string
}

/** GET /support-material-offers/pending-source (LEADER) — đề nghị chuyển vật tư TỪ khu mình. */
export function usePendingSourceOffers(enabled = true) {
  return useQuery({
    queryKey: [...supportKeys.all, 'pending-source'],
    queryFn: () => api<PendingSourceOffer[]>('/api/v1/support-material-offers/pending-source'),
    enabled,
    refetchInterval: 10000,
  })
}

/** POST .../materials/{materialId}/approve-source (LEADER khu nguồn). */
export function useApproveSupportMaterialSource() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({
      requestId,
      itemId,
      version,
    }: {
      requestId: string
      itemId: string
      version: number
    }) =>
      api<SupportResponseMaterial>(
        `/api/v1/support-requests/${requestId}/responses/materials/${itemId}/approve-source`,
        {
          method: 'POST',
          headers: { 'If-Match': `"${version}"` },
          body: JSON.stringify({ version }),
        },
      ),
    onSuccess: () => qc.invalidateQueries({ queryKey: supportKeys.all }),
  })
}

/** PATCH partial; `version` gửi qua If-Match để BE chặn ghi đè (412). */
export function useUpdateSupportRequest() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({
      id,
      version,
      ...input
    }: Partial<CreateSupportInput> & { id: string; version: number }) =>
      api<SupportRequest>(`/api/v1/support-requests/${id}`, {
        method: 'PATCH',
        headers: { 'If-Match': `"${version}"` },
        body: JSON.stringify(payload(input as CreateSupportInput)),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: supportKeys.all }),
  })
}

/* ------------------------------------------------------------------------ */
/* Phát hành / đóng / phản hồi / duyệt (LEADER, trừ response do MO gửi)      */
/* ------------------------------------------------------------------------ */

function useSupportMutation<TVars, TResult>(fn: (vars: TVars) => Promise<TResult>) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: () => qc.invalidateQueries({ queryKey: supportKeys.all }),
  })
}

/** POST /support-requests/{id}/publish — công bố yêu cầu cho các cộng đoàn. */
export function usePublishSupportRequest() {
  return useSupportMutation(({ id, version }: { id: string; version: number }) =>
    api<SupportRequest>(`/api/v1/support-requests/${id}/publish`, {
      method: 'POST',
      headers: { 'If-Match': `"${version}"` },
      body: JSON.stringify({ version }),
    }),
  )
}

/** POST /support-requests/{id}/fulfill — xác nhận đã nhận đủ quà của yêu cầu quyên góp (03/12/2026). */
export function useFulfillSupportRequest() {
  return useSupportMutation(({ id, version }: { id: string; version: number }) =>
    api<SupportRequest>(`/api/v1/support-requests/${id}/fulfill`, {
      method: 'POST',
      headers: { 'If-Match': `"${version}"` },
      body: JSON.stringify({ version }),
    }),
  )
}

/** POST /support-requests/{id}/close — đóng / huỷ kèm lý do. */
export function useCloseSupportRequest() {
  return useSupportMutation(
    ({
      id,
      version,
      status,
      reason,
    }: {
      id: string
      version: number
      status: 'CLOSED' | 'CANCELLED'
      reason?: string
    }) =>
      api<SupportRequest>(`/api/v1/support-requests/${id}/close`, {
        method: 'POST',
        headers: { 'If-Match': `"${version}"` },
        body: JSON.stringify({ version, status, reason: reason || null }),
      }),
  )
}

/** GET /support-requests/{id}/responses — phản hồi của các cộng đoàn. */
export function useSupportResponses(id?: string) {
  return useQuery({
    queryKey: [...supportKeys.all, 'responses', id ?? ''],
    queryFn: async () => {
      const res = await api<SupportResponse[] | { data?: SupportResponse[] }>(
        `/api/v1/support-requests/${id}/responses`,
      )
      return Array.isArray(res) ? res : (res.data ?? [])
    },
    enabled: Boolean(id),
  })
}

/** POST /support-response-materials/{itemId}/approve — duyệt số lượng vật tư hỗ trợ. */
export function useApproveSupportMaterial() {
  return useSupportMutation(
    ({ itemId, version, approvedQuantity }: { itemId: string; version: number; approvedQuantity: number }) =>
      api<SupportResponseMaterial>(`/api/v1/support-response-materials/${itemId}/approve`, {
        method: 'POST',
        headers: { 'If-Match': `"${version}"` },
        body: JSON.stringify({ version, approvedQuantity }),
      }),
  )
}

export function useRejectSupportMaterial() {
  return useSupportMutation(
    ({ itemId, version, reason }: { itemId: string; version: number; reason: string }) =>
      api<SupportResponseMaterial>(`/api/v1/support-response-materials/${itemId}/reject`, {
        method: 'POST',
        headers: { 'If-Match': `"${version}"` },
        body: JSON.stringify({ version, reason }),
      }),
  )
}

export function useApproveSupportMember() {
  return useSupportMutation(({ memberId, version }: { memberId: string; version: number }) =>
    api<SupportResponseMember>(`/api/v1/support-response-members/${memberId}/approve`, {
      method: 'POST',
      headers: { 'If-Match': `"${version}"` },
      body: JSON.stringify({ version }),
    }),
  )
}

export function useRejectSupportMember() {
  return useSupportMutation(
    ({ memberId, version, reason }: { memberId: string; version: number; reason: string }) =>
      api<SupportResponseMember>(`/api/v1/support-response-members/${memberId}/reject`, {
        method: 'POST',
        headers: { 'If-Match': `"${version}"` },
        body: JSON.stringify({ version, reason }),
      }),
  )
}

export interface SupportSummaryDto {
  seasonId: string
  totalRequests: number
  requests: Array<{ status: string; count: number }>
  communities: Array<{
    respondingCommunityId?: string | null
    responses: number
    offeredMembers: number
    approvedMembers: number
    completedMembers: number
  }>
  calculatedAt: string
}

/** GET /seasons/{seasonId}/support-summary — tổng hợp hỗ trợ chéo (ban hành giáo). */
export function useSupportSummary(seasonId?: string) {
  return useQuery({
    queryKey: [...supportKeys.all, 'summary', seasonId ?? ''],
    queryFn: () => api<SupportSummaryDto>(`/api/v1/seasons/${seasonId}/support-summary`),
    enabled: Boolean(seasonId),
    retry: false,
  })
}

/** Phiếu chuyển kho của Resource sau khi LEADER duyệt (version là của bảng support_transfer, khác version item). */
export interface SupportTransfer {
  supportResponseMaterialId: string
  sourceWorkAreaId: string
  targetWorkAreaId: string
  materialId: string
  quantity: number
  status: 'IN_TRANSIT' | 'RECEIVED' | string
  transferredAt: string
  receivedUsableQuantity?: number | null
  receivedUnusableQuantity?: number | null
  receivedConfirmedBy?: string | null
  receivedConfirmedAt?: string | null
  note?: string | null
  version: number
}

/** GET /support-response-materials/{itemId}/support-transfer (MO) — phiếu chuyển + version hiện tại để nhận hàng. */
export function useSupportTransfer(itemId?: string, enabled = true) {
  return useQuery({
    queryKey: [...supportKeys.all, 'transfer', itemId ?? ''],
    queryFn: () => api<SupportTransfer>(`/api/v1/support-response-materials/${itemId}/support-transfer`),
    enabled: Boolean(itemId) && enabled,
    retry: false,
  })
}

/** POST /support-response-materials/{itemId}/confirm-receipt (MO) — số thực nhận; chỉ usable vào kho. */
export function useConfirmSupportMaterialReceipt() {
  return useSupportMutation(
    ({
      itemId,
      version,
      usableQuantity,
      unusableQuantity,
      note,
    }: {
      itemId: string
      version: number
      usableQuantity: number
      unusableQuantity?: number
      note?: string
    }) =>
      api<unknown>(`/api/v1/support-response-materials/${itemId}/confirm-receipt`, {
        method: 'POST',
        headers: { 'If-Match': `"${version}"` },
        body: JSON.stringify({
          version,
          receivedUsableQuantity: usableQuantity,
          receivedUnusableQuantity: unusableQuantity ?? 0,
          note: note || null,
        }),
      }),
  )
}

/** Kết quả đồng bộ tức thời: trạng thái yêu cầu đã được TaskExecution cập nhật ngay sau khi MO nhận vật tư. */
export interface SupportReceiptReconciliation {
  supportRequestId: string
  status: string
  version: number
  item: SupportResponseMaterial
}

/**
 * POST /support-response-materials/{itemId}/reconcile (LEADER, MO) — MO vừa xác nhận nhận vật tư ở Resource,
 * gọi ngay để TaskExecution kéo snapshot và trả trạng thái mới (không phải chờ event/worker tới 15 giây).
 */
export function useReconcileSupportMaterialReceipt() {
  return useSupportMutation(({ itemId }: { itemId: string }) =>
    api<SupportReceiptReconciliation>(`/api/v1/support-response-materials/${itemId}/reconcile`, {
      method: 'POST',
    }),
  )
}