// Bám lưới (grid snap) + bám cạnh/mặt (edge/face snap) — logic THUẦN.
//
// Vì sao tách khỏi canvas: toạ độ là dữ liệu người dùng (lưu lên server), nên
// quy tắc bám phải test được mà không cần WebGL. `BuilderCanvas` chỉ đo hộp bao
// (AABB) của item rồi gọi `snapPosition`; mọi quyết định nằm ở đây.
//
// Quy ước (khớp `types.ts`): `position` = TÂM ĐÁY của model, Y là trục đứng.
// Vì vậy hộp bao của item là [x ± w/2, y, y + h] × [z ± d/2].
//
// Hai chế độ bám, cùng bật được:
// • Lưới: làm tròn toạ độ về bội số `gridStep` (mặc định 0,5 m) — tránh lệch lẻ.
// • Cạnh/mặt: nếu một mặt của model khác nằm trong `edgeThreshold` mét, kéo model
//   vào đúng mặt đó (dính tường, xếp chồng lên mái/nền, thẳng hàng mép).
//   Chỉ nhận ứng viên khi hộp sau khi bám THỰC SỰ chạm/gần model kia (khoảng cách
//   hộp ≤ ngưỡng) — tránh "bám" một model ở tận đâu đó chỉ vì trùng toạ độ trục.

import type { Vec3 } from './types'

export interface SnapSettings {
  /** Bật bám lưới. */
  grid: boolean
  /** Bước lưới (mét) — 0,25 / 0,5 / 1. */
  gridStep: number
  /** Bật bám cạnh/mặt của model khác. */
  edge: boolean
  /** Khoảng cách tối đa (mét) để coi là "gần" và bám. */
  edgeThreshold: number
}

/** Hộp bao trục song song (AABB) trong toạ độ của lớp (đã bỏ offset tách lớp). */
export interface Aabb {
  min: Vec3
  max: Vec3
}

export const DEFAULT_SNAP_SETTINGS: SnapSettings = {
  grid: true,
  gridStep: 0.5,
  edge: true,
  edgeThreshold: 0.35,
}

const round3 = (value: number): number => Number(value.toFixed(3))

/** Đọc lại cài đặt đã lưu (localStorage) — giá trị lạ bị thay bằng mặc định. */
export function sanitizeSnapSettings(raw: unknown): SnapSettings {
  const out: SnapSettings = { ...DEFAULT_SNAP_SETTINGS }
  if (!raw || typeof raw !== 'object') return out
  const value = raw as Record<string, unknown>
  if (typeof value.grid === 'boolean') out.grid = value.grid
  if (typeof value.edge === 'boolean') out.edge = value.edge
  if (typeof value.gridStep === 'number' && Number.isFinite(value.gridStep) && value.gridStep > 0) {
    out.gridStep = value.gridStep
  }
  if (
    typeof value.edgeThreshold === 'number' &&
    Number.isFinite(value.edgeThreshold) &&
    value.edgeThreshold >= 0
  ) {
    out.edgeThreshold = value.edgeThreshold
  }
  return out
}

/** Hộp bao của item tại vị trí `position` (tâm đáy). */
export function boxOf(position: Vec3, size: Vec3): Aabb {
  return {
    min: [
      position[0] - size[0] / 2,
      position[1],
      position[2] - size[2] / 2,
    ],
    max: [
      position[0] + size[0] / 2,
      position[1] + size[1],
      position[2] + size[2] / 2,
    ],
  }
}

function gapOnAxis(aMin: number, aMax: number, bMin: number, bMax: number): number {
  return Math.max(0, aMin - bMax, bMin - aMax)
}

/** Khoảng cách ngắn nhất giữa hai hộp (0 = chạm nhau). */
export function boxGap(a: Aabb, b: Aabb): number {
  const dx = gapOnAxis(a.min[0], a.max[0], b.min[0], b.max[0])
  const dy = gapOnAxis(a.min[1], a.max[1], b.min[1], b.max[1])
  const dz = gapOnAxis(a.min[2], a.max[2], b.min[2], b.max[2])
  return Math.hypot(dx, dy, dz)
}

/**
 * Ứng viên bám trên một trục. Thứ tự ưu tiên khi khoảng cách bằng nhau:
 * mặt dưới/trước → mặt trên/sau → tâm.
 */
function candidatesOnAxis(axis: 0 | 1 | 2, size: Vec3, neighbor: Aabb): number[] {
  const n = neighbor
  if (axis === 1) {
    // Y: position là ĐÁY → dính mặt trên, treo dưới, hoặc căn giữa theo chiều cao.
    return [n.max[1], n.min[1] - size[1], (n.min[1] + n.max[1]) / 2 - size[1] / 2]
  }
  const half = size[axis] / 2
  return [n.max[axis] + half, n.min[axis] - half, (n.min[axis] + n.max[axis]) / 2]
}

function bestCandidate(
  axis: 0 | 1 | 2,
  current: Vec3,
  size: Vec3,
  neighbors: Aabb[],
  threshold: number,
): number | null {
  let best: number | null = null
  let bestDelta = Number.POSITIVE_INFINITY

  for (const neighbor of neighbors) {
    for (const candidate of candidatesOnAxis(axis, size, neighbor)) {
      const delta = Math.abs(candidate - current[axis])
      if (delta > threshold || delta >= bestDelta) continue
      const test: Vec3 = [current[0], current[1], current[2]]
      test[axis] = candidate
      // Ứng viên chỉ có nghĩa khi model thực sự kề/chạm model kia (không bám vô hình).
      const gap = boxGap(boxOf(test, size), neighbor)
      if (gap > threshold) continue
      best = candidate
      bestDelta = delta
    }
  }

  return best
}

export interface SnapInput {
  /** Vị trí thô (tâm đáy) trước khi bám. */
  proposed: Vec3
  /** Kích thước thế giới của model [rộng, cao, sâu]. */
  size: Vec3
  /** Hộp bao các model khác trong CÙNG hệ toạ độ (đã trừ offset tách lớp). */
  neighbors: Aabb[]
  settings: SnapSettings
  /**
   * Trục được bám. `xz` dùng khi ghim lên bề mặt (phải giữ đúng điểm chạm theo Y);
   * mặc định `xyz` cho đặt trên mặt đất và kéo gizmo.
   */
  axes?: 'xyz' | 'xz'
}

/**
 * Trả vị trí đã bám. Thứ tự xử lý X → Z → Y (Y sau cùng vì xếp chồng phụ thuộc
 * vị trí ngang đã chốt). Mỗi trục: ưu tiên bám cạnh/mặt nếu có, nếu không mới
 * làm tròn về lưới.
 */
export function snapPosition({
  proposed,
  size,
  neighbors,
  settings,
  axes = 'xyz',
}: SnapInput): Vec3 {
  const out: Vec3 = [proposed[0], proposed[1], proposed[2]]
  const threshold = Math.max(0, settings.edgeThreshold)
  const useEdge = settings.edge && threshold > 0 && neighbors.length > 0
  const axisOrder: (0 | 1 | 2)[] = axes === 'xz' ? [0, 2] : [0, 2, 1]

  for (const axis of axisOrder) {
    let next = useEdge
      ? bestCandidate(axis, out, size, neighbors, threshold)
      : null
    if (next === null && settings.grid && settings.gridStep > 0) {
      next = Math.round(out[axis] / settings.gridStep) * settings.gridStep
    }
    if (next !== null) out[axis] = round3(next)
  }

  return [round3(out[0]), round3(out[1]), round3(out[2])]
}
