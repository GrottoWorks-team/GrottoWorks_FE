// Work-area API hooks. BE không có /areas phẳng: khu vực luôn nằm trong một
// mùa (/api/v1/seasons/{seasonId}/work-areas), nên "tất cả các mùa" = gọi
// song song từng mùa rồi gộp.
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo } from 'react'
import { api } from '@/lib/api'
import i18n from '@/lib/i18n'
import { useAuth } from '@/lib/auth'
import type { CreateWorkAreaRequest, WorkAreaDto } from '@/types/parish'
import { toWorkArea } from '@/features/parish/mappers'
import { useSeasons } from '@/features/season/api'
import { useSeasonContext } from '@/features/season/season-context'

export { useUsers } from '@/features/users/api'
export { useCommunities } from '@/features/communities/api'
export { useSeasons } from '@/features/season/api'

export const areaKeys = {
  all: ['areas'] as const,
  bySeason: (seasonId: string) => ['areas', seasonId] as const,
}

/** GET /api/v1/seasons/{seasonId}/work-areas — một mùa. */
export function useSeasonAreas(seasonId?: string) {
  const { user } = useAuth()
  return useQuery({
    queryKey: [...areaKeys.bySeason(seasonId ?? ''), user?.id, user?.role, user?.parishId, user?.communityId],
    queryFn: async () => {
      const list = await api<WorkAreaDto[]>(
        `/api/v1/seasons/${seasonId}/work-areas?size=100`,
      )
      return list.map(toWorkArea).filter((area) => user?.role !== 'MO' || area.officerId === user.id)
    },
    enabled: Boolean(seasonId),
  })
}

/** Gộp khu vực của nhiều mùa. Khi seasonIds không truyền: tự động lấy tất cả các mùa. */
export function useAreas(seasonIds?: string[]) {
  const { user } = useAuth()
  const { data: allSeasons = [], isPending: seasonsPending, isError: seasonsError, error: seasonError, refetch: refetchSeasons } = useSeasons()
  const effectiveSeasonIds = seasonIds ?? allSeasons.map((s) => s.id)
  const results = useQueries({
    queries: effectiveSeasonIds.map((seasonId) => ({
      queryKey: [...areaKeys.bySeason(seasonId), user?.id, user?.role, user?.parishId, user?.communityId],
      queryFn: async () => {
        const list = await api<WorkAreaDto[]>(
          `/api/v1/seasons/${seasonId}/work-areas?size=100`,
        )
        return list.map(toWorkArea).filter((area) => user?.role !== 'MO' || area.officerId === user.id)
      },
      enabled: Boolean(seasonId),
    })),
  })

  return {
    data: results.flatMap((r) => r.data ?? []),
    isPending: (seasonIds === undefined && seasonsPending) || results.some((r) => r.isPending),
    isError: (seasonIds === undefined && seasonsError) || results.some((r) => r.isError),
    error: (seasonIds === undefined ? seasonError : null) ?? results.find((r) => r.isError)?.error,
    refetch: () => Promise.all([...results.map((r) => r.refetch()), ...(seasonIds === undefined ? [refetchSeasons()] : [])]),
  }
}

/**
 * Khu vực trong phạm vi mùa đang chọn trên header — dùng cho các trang theo
 * role (task, chấm công, vật tư, mua hàng…) để mọi phép "khu của tôi" chỉ còn
 * tính trong mùa hiện tại. Role không có picker mùa (PARISH) → toàn bộ như cũ.
 */
export function useScopedAreas() {
  const { seasonId, isPending } = useSeasonContext()
  // Chưa biết mùa hiệu lực (danh sách mùa đang tải) → KHÔNG gọi /work-areas cho
  // mọi mùa (N request thừa rồi gọi lại lần nữa khi mùa resolve).
  return useAreas(seasonId ? [seasonId] : isPending ? [] : undefined)
}

/**
 * Khu vực do người dùng hiện tại phụ trách vật tư (officerId = user.id) trong
 * mùa đang chọn — dùng cho form MO để không thấy/lộ khu của người khác hoặc
 * khu của mùa khác (26/11/2026).
 */
export function useMyOfficerAreas() {
  const { user } = useAuth()
  const { data, isPending } = useScopedAreas()
  const data2 = useMemo(
    () => (user?.id ? data.filter((area) => area.officerId === user.id) : []),
    [data, user?.id],
  )
  return { data: data2, isPending }
}

/** GET /api/v1/work-areas/{id}/progress — tiến độ task của khu (ParishCoordination). */
export interface WorkAreaProgressDto {
  workAreaId: string
  seasonId: string
  workAreaStatus: string
  totalTasks: number
  cancelledTasks: number
  eligibleTasks: number
  completedTasks: number
  overdueTasks: number
  calculatedAt: string
}

export function useAreaProgress(areaId?: string) {
  const { user } = useAuth()
  return useQuery({
    queryKey: ['area', areaId ?? '', 'progress', user?.id, user?.role, user?.parishId, user?.communityId] as const,
    queryFn: () => api<WorkAreaProgressDto>(`/api/v1/work-areas/${areaId}/progress`),
    enabled: Boolean(areaId),
    retry: false,
  })
}

/** GET /api/v1/work-areas/{id} */
export function useArea(id?: string) {
  const { user } = useAuth()
  return useQuery({
    queryKey: ['area', id ?? '', user?.id, user?.role, user?.parishId, user?.communityId],
    queryFn: async () => toWorkArea(await api<WorkAreaDto>(`/api/v1/work-areas/${id}`)),
    enabled: Boolean(id),
  })
}

export function useCreateArea() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ seasonId, ...data }: CreateWorkAreaRequest & { seasonId: string }) =>
      api<WorkAreaDto>(`/api/v1/seasons/${seasonId}/work-areas`, {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    onSettled: () => qc.invalidateQueries({ queryKey: areaKeys.all }),
  })
}

// Optimistic concurrency: BE bắt buộc If-Match cho PATCH/PUT (thiếu → 400
// INVALID_IF_MATCH, lệch version → 412).
const ifMatch = (version?: number): Record<string, string> =>
  version === undefined ? {} : { 'If-Match': `"${version}"` }

export interface AreaUpdateInput {
  id: string
  /** version hiện tại của khu — BE tăng sau mỗi lời gọi nên hook tự chuyền tiếp. */
  version?: number
  name?: string
  description?: string
  startDate?: string
  deadline?: string
  categoryId?: string
  communityId?: string | null
  leaderId?: string
  officerId?: string
  /** Ghim vị trí trên sơ đồ (0..1); `null` = bỏ ghim. */
  mapX?: number | null
  mapY?: number | null
}

/**
 * Cập nhật khu vực = nhiều lời gọi, vì BE tách endpoint theo nghiệp vụ:
 *   PATCH /work-areas/{id}                    → tên / mô tả / hạng mục / ngày
 *   PUT   /work-areas/{id}/community          → cộng đoàn phụ trách
 *   PUT   /work-areas/{id}/leader             → trưởng khu (user role LEADER, đang Active)
 *   PUT   /work-areas/{id}/material-officer   → trưởng nhóm vật tư (user role MO)
 * Mỗi lời gọi trả WorkAreaDto với version mới → dùng làm If-Match cho lời gọi kế.
 */
export class PartialAreaUpdateError extends Error {
  constructor(detail: string) {
    super(i18n.t('features.areas.partialSave', { detail }))
    this.name = 'PartialAreaUpdateError'
  }
}

export function useUpdateArea() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({
      id,
      version,
      name,
      description,
      startDate,
      deadline,
      categoryId,
      leaderId,
      officerId,
      mapX,
      mapY,
    }: AreaUpdateInput) => {
      let current = version
      let dto: WorkAreaDto | undefined

      const planning = {
        name,
        description,
        startDate,
        deadline,
        categoryId,
        // 26/11/2026: ghim khu lưu ở BE — `null` để xoá, bỏ trống = không đổi.
        ...(mapX !== undefined || mapY !== undefined
          ? { mapX: mapX ?? null, mapY: mapY ?? null }
          : {}),
      }
      try {
        if (Object.values(planning).some((v) => v !== undefined)) {
          dto = await api<WorkAreaDto>(`/api/v1/work-areas/${id}`, {
            method: 'PATCH',
            headers: ifMatch(current),
            body: JSON.stringify(planning),
          })
          current = dto.version ?? current
        }

        if (leaderId) {
          dto = await api<WorkAreaDto>(`/api/v1/work-areas/${id}/leader`, {
            method: 'PUT',
            headers: ifMatch(current),
            body: JSON.stringify({ userId: leaderId }),
          })
          current = dto.version ?? current
        }

        if (officerId) {
          dto = await api<WorkAreaDto>(`/api/v1/work-areas/${id}/material-officer`, {
            method: 'PUT',
            headers: ifMatch(current),
            body: JSON.stringify({ userId: officerId }),
          })
        }

        return dto ? toWorkArea(dto) : undefined
      } catch (error) {
        if (dto) throw new PartialAreaUpdateError(error instanceof Error ? error.message : '')
        throw error
      }
    },
    onSettled: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: areaKeys.all }),
        qc.invalidateQueries({ queryKey: ['area'] }),
      ])
    },
  })
}

/** Gán trưởng khu (PUT /work-areas/{id}/leader). */
export function useAssignAreaLeader() {
  return useUpdateArea()
}

/** Gán trưởng nhóm vật tư (PUT /work-areas/{id}/material-officer). */
export function useAssignAreaOfficer() {
  return useUpdateArea()
}

/**
 * P1-3 (01/12/2026): khu vực không phát sinh việc nào (chỉ quyên góp, đã gộp…) do giáo xứ xác nhận
 * để đi tiếp sang bước kiểm tra sẵn sàng thay vì chờ việc không bao giờ có.
 *   POST /api/v1/work-areas/{id}/confirm-no-work  (PARISH/ADMIN, If-Match)
 */
export function useConfirmAreaNoWork() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, version }: { id: string; version?: number }) =>
      api<WorkAreaDto>(`/api/v1/work-areas/${id}/confirm-no-work`, {
        method: 'POST',
        headers: ifMatch(version),
      }).then(toWorkArea),
    onSuccess: () => qc.invalidateQueries({ queryKey: areaKeys.all }),
  })
}

// BE CHƯA có `DELETE /api/v1/work-areas/{id}` → không cung cấp hook xoá khu vực.

/** PUT /api/v1/work-areas/{workAreaId}/community (B7) */
export function useAssignWorkAreaCommunity() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({
      workAreaId,
      communityId,
      version,
    }: {
      workAreaId: string
      communityId: string
      version?: number
    }) =>
      api<WorkAreaDto>(`/api/v1/work-areas/${workAreaId}/community`, {
        method: 'PUT',
        headers: version ? { 'If-Match': String(version) } : undefined,
        body: JSON.stringify({ communityId }),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: areaKeys.all }),
  })
}

/** PUT /api/v1/work-areas/{workAreaId}/leader (B8) */
export function useAssignWorkAreaLeader() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({
      workAreaId,
      userId,
      version,
    }: {
      workAreaId: string
      userId: string
      version?: number
    }) =>
      api<WorkAreaDto>(`/api/v1/work-areas/${workAreaId}/leader`, {
        method: 'PUT',
        headers: version ? { 'If-Match': String(version) } : undefined,
        body: JSON.stringify({ userId }),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: areaKeys.all }),
  })
}

/** PUT /api/v1/work-areas/{workAreaId}/material-officer (B9) */
export function useAssignWorkAreaMaterialOfficer() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({
      workAreaId,
      userId,
      version,
    }: {
      workAreaId: string
      userId: string
      version?: number
    }) =>
      api<WorkAreaDto>(`/api/v1/work-areas/${workAreaId}/material-officer`, {
        method: 'PUT',
        headers: version ? { 'If-Match': String(version) } : undefined,
        body: JSON.stringify({ userId }),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: areaKeys.all }),
  })
}
