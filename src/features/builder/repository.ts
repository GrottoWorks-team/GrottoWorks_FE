// Ranh giới lưu trữ của editor.
//
// Lịch sử:
// • Giai đoạn A (10/11/2026): lưu `localStorage` — chỉ thấy trên đúng trình duyệt đó.
// • 02/12/2026 (giai đoạn B): lưu lên server qua `GET/PUT /api/v1/work-areas/{id}/design-scene`
//   để trưởng khu, ban hành giáo và app TNV cùng thấy một bản thiết kế. `LocalSceneRepository`
//   vẫn được giữ cho test và cho dữ liệu cũ.
//
// Logic scene/layer/transform chỉ biết interface này nên không phải viết lại khi đổi nơi lưu.
// Server kiểm lại toàn bộ tài liệu (422 `SCENE_INVALID`) và chống ghi đè bằng `If-Match`
// (409 `SCENE_REVISION_CONFLICT`).
import { ApiError, api } from '@/lib/api'
import { deserializeScene, serializeScene } from './serialize'
import type { ConstructionLayer, ConstructionScene, SceneItem, Vec3 } from './types'

export interface SceneRepository {
  /** Trả null khi chưa từng lưu scene cho work area này. */
  load(workAreaId: string): Promise<ConstructionScene | null>
  /** Lưu và trả scene đã cập nhật `updatedAt`. */
  save(scene: ConstructionScene): Promise<ConstructionScene>
  clear(workAreaId: string): Promise<void>
}

/** Key riêng, KHÔNG dùng chung với `grotto-designs-v1` (review 2D/3D). */
export const SCENE_STORAGE_PREFIX = 'grotto-builder-scene-v1'

export class LocalSceneRepository implements SceneRepository {
  constructor(private readonly storage: Storage = window.localStorage) {}

  private key(workAreaId: string): string {
    return `${SCENE_STORAGE_PREFIX}:${workAreaId}`
  }

  async load(workAreaId: string): Promise<ConstructionScene | null> {
    const raw = this.storage.getItem(this.key(workAreaId))
    if (!raw) return null
    // Dữ liệu hỏng → coi như chưa có, không làm sập editor.
    try {
      return deserializeScene(raw)
    } catch {
      return null
    }
  }

  async save(scene: ConstructionScene): Promise<ConstructionScene> {
    const next: ConstructionScene = { ...scene, updatedAt: new Date().toISOString() }
    try {
      this.storage.setItem(this.key(scene.workAreaId), serializeScene(next))
    } catch {
      throw new Error('SCENE_SAVE_FAILED')
    }
    return next
  }

  async clear(workAreaId: string): Promise<void> {
    this.storage.removeItem(this.key(workAreaId))
  }
}

// ── Giai đoạn B: lưu trên server ────────────────────────────────────────────

export interface SceneDocumentDto {
  schemaVersion: number
  layers: {
    id: string
    name: string
    order: number
    visible: boolean
    locked: boolean
    taskIds?: string[] | null
  }[]
  items: {
    id: string
    assetId: string
    layerId: string
    position: number[]
    rotation: number[]
    scale: number[]
    /** Tuỳ chọn: tên hiển thị do người dùng đặt. */
    name?: string | null
    /** Tuỳ chọn: khoá riêng item. */
    locked?: boolean | null
  }[]
}

interface WorkAreaSceneDto {
  workAreaId: string
  revision: number
  schemaVersion: number
  contentHash: string
  scene: SceneDocumentDto
  updatedByUserId: string
  updatedAt: string
}

/** Tên scene không phải dữ liệu thiết kế → giữ cục bộ để hiển thị lại sau khi tải. */
const NAME_PREFIX = 'grotto-builder-scene-name-v1'

const toVec3 = (value: number[] | undefined): Vec3 => [
  Number(value?.[0] ?? 0),
  Number(value?.[1] ?? 0),
  Number(value?.[2] ?? 0),
]

/** DTO của server → scene của editor (server đã kiểm cấu trúc nên không kiểu lại). */
export function sceneFromDto(
  workAreaId: string,
  dto: WorkAreaSceneDto,
  name = '',
): ConstructionScene {
  const layers: ConstructionLayer[] = (dto.scene?.layers ?? []).map((layer) => ({
    id: layer.id,
    name: layer.name,
    order: layer.order,
    visible: layer.visible,
    locked: layer.locked,
    taskIds: layer.taskIds ?? [],
  }))
  const items: SceneItem[] = (dto.scene?.items ?? []).map((item) => ({
    id: item.id,
    assetId: item.assetId,
    layerId: item.layerId,
    position: toVec3(item.position),
    rotation: toVec3(item.rotation),
    scale: toVec3(item.scale),
    ...(item.name ? { name: item.name } : {}),
    ...(item.locked ? { locked: true } : {}),
  }))
  return {
    schemaVersion: dto.schemaVersion,
    id: `scene-${workAreaId}`,
    workAreaId,
    name,
    layers: layers.sort((a, b) => a.order - b.order),
    items,
    updatedAt: dto.updatedAt,
  }
}

/** Scene của editor → tài liệu gửi lên server (chỉ bố cục, không có file model). */
export function sceneToDto(scene: ConstructionScene): SceneDocumentDto {
  return {
    schemaVersion: scene.schemaVersion,
    layers: scene.layers.map((layer) => ({
      id: layer.id,
      name: layer.name,
      order: layer.order,
      visible: layer.visible,
      locked: layer.locked,
      taskIds: layer.taskIds,
    })),
    items: scene.items.map((item) => ({
      id: item.id,
      assetId: item.assetId,
      layerId: item.layerId,
      position: item.position,
      rotation: item.rotation,
      scale: item.scale,
      name: item.name ?? null,
      locked: item.locked ?? null,
    })),
  }
}

/**
 * Lưu trên server. `revision` từng khu vực được giữ trong bộ nhớ để gửi `If-Match` — hai
 * tab/người cùng sửa thì lần lưu sau nhận 409 thay vì ghi đè âm thầm.
 */
export class HttpSceneRepository implements SceneRepository {
  private readonly revisions = new Map<string, number>()

  constructor(private readonly storage: Storage = window.localStorage) {}

  revisionOf(workAreaId: string): number | undefined {
    return this.revisions.get(workAreaId)
  }

  async load(workAreaId: string): Promise<ConstructionScene | null> {
    const dto = await api<WorkAreaSceneDto | undefined>(
      `/api/v1/work-areas/${workAreaId}/design-scene`,
    )
    if (!dto) {
      this.revisions.delete(workAreaId)
      return null
    }

    this.revisions.set(workAreaId, dto.revision)
    try {
      // Bản sao cục bộ chỉ để mở nhanh/offline, server vẫn là nguồn sự thật.
      this.storage.setItem(`${SCENE_STORAGE_PREFIX}:${workAreaId}`, JSON.stringify(dto.scene))
    } catch {
      // Không cache được thì thôi.
    }
    return sceneFromDto(workAreaId, dto, this.storage.getItem(`${NAME_PREFIX}:${workAreaId}`) ?? '')
  }

  async save(scene: ConstructionScene): Promise<ConstructionScene> {
    const revision = this.revisions.get(scene.workAreaId)
    const headers: Record<string, string> = {}
    if (revision !== undefined) headers['If-Match'] = `"${revision}"`

    const dto = await api<WorkAreaSceneDto>(`/api/v1/work-areas/${scene.workAreaId}/design-scene`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({ scene: sceneToDto(scene) }),
    })

    this.revisions.set(scene.workAreaId, dto.revision)
    try {
      this.storage.setItem(`${NAME_PREFIX}:${scene.workAreaId}`, scene.name)
    } catch {
      // Tên chỉ để hiển thị — bỏ qua.
    }

    return sceneFromDto(scene.workAreaId, dto, scene.name)
  }

  async clear(): Promise<void> {
    // Không có API xoá: bản đã lưu là hồ sơ thiết kế của khu vực (còn lịch sử phiên bản).
    throw new ApiError(
      409,
      'Bản thiết kế đã lưu trên server không xoá được từ trình dựng.',
      'SCENE_DELETE_UNSUPPORTED',
    )
  }
}

export const sceneRepository: SceneRepository = new HttpSceneRepository()
