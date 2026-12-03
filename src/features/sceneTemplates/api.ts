// 03/12/2026: **template công trình dùng chung** (`/api/v1/scene-templates`).
//
// Khác với catalog mẫu 3D (`design-assets` — từng model lẻ), template là một SCENE nhiều lớp
// (layers + items) do trưởng khu dựng xong rồi chia sẻ lên hệ thống để khu vực khác áp dụng lại.
// BE kiểm lại tài liệu bằng đúng bộ quy tắc của `PUT design-scene` (422 `SCENE_INVALID`).
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/api'
import type { SceneDocumentDto } from '../builder/repository'

export type SceneTemplateStatus = 'DRAFT' | 'PUBLISHED' | 'DEPRECATED'

/** Dòng trong danh sách — không kèm tài liệu scene. */
export interface SceneTemplateSummaryDto {
  id: string
  name: string
  description?: string | null
  layerCount: number
  itemCount: number
  status: SceneTemplateStatus
  sourceWorkAreaId?: string | null
  createdByUserId: string
  createdAt: string
  publishedAt?: string | null
}

/** Một template kèm tài liệu scene để áp vào khu vực. */
export interface SceneTemplateDto extends SceneTemplateSummaryDto {
  scene: SceneDocumentDto
}

export interface CreateSceneTemplateInput {
  name: string
  description?: string | null
  scene: SceneDocumentDto
  sourceWorkAreaId?: string | null
  /** false = lưu nháp (chỉ mình thấy), true = chia sẻ ngay cho mọi giáo xứ. */
  publish: boolean
}

export const sceneTemplateKeys = {
  all: ['scene-templates'] as const,
  list: (mine: boolean) => ['scene-templates', mine ? 'mine' : 'shared'] as const,
  detail: (id: string) => ['scene-templates', 'detail', id] as const,
}

/** Danh sách template dùng chung (+ bản nháp của chính mình khi `mine`). */
export function useSceneTemplates(mine = false) {
  return useQuery({
    queryKey: sceneTemplateKeys.list(mine),
    queryFn: () =>
      api<SceneTemplateSummaryDto[]>(`/api/v1/scene-templates${mine ? '?mine=true' : ''}`),
    staleTime: 60_000,
  })
}

/** Tài liệu scene đầy đủ của một template (chỉ tải khi người dùng bấm Áp dụng). */
export async function fetchSceneTemplate(id: string): Promise<SceneTemplateDto> {
  return api<SceneTemplateDto>(`/api/v1/scene-templates/${id}`)
}

/** Chia sẻ scene hiện tại thành template dùng chung. */
export function useCreateSceneTemplate() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: CreateSceneTemplateInput) =>
      api<SceneTemplateSummaryDto>('/api/v1/scene-templates', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: sceneTemplateKeys.all }),
  })
}

/** Ngừng dùng chung một template (tác giả hoặc ADMIN). Khu vực đã áp dụng vẫn giữ bản sao. */
export function useDeprecateSceneTemplate() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) =>
      api<SceneTemplateSummaryDto>(`/api/v1/scene-templates/${id}/deprecate`, { method: 'POST' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: sceneTemplateKeys.all }),
  })
}
