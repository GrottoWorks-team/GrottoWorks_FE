// 02/12/2026: sinh bản nháp nhiệm vụ từ một lớp thiết kế 3D.
//
// Trưởng khu dựng công trình theo lớp (nền móng → kết cấu → bao phủ → trang trí);
// mỗi lớp là một hạng mục thi công thật. Thay vì bắt họ gõ lại, builder mở form
// nhiệm vụ với:
//   • tên việc = "Thi công lớp <tên lớp>"
//   • hướng dẫn làm = danh sách hạng mục trong lớp (kèm số lượng) + ghi chú cách làm.
// Người dùng vẫn sửa được trước khi lưu — đây chỉ là bản nháp.
import i18n from '@/lib/i18n'
import { itemsOfLayer } from './scene'
import type { ConstructionLayer, ConstructionScene } from './types'

export interface LayerTaskDraft {
  title: string
  instructions: string
}

/**
 * @param assetNames bảng `assetId → tên hiển thị` (lấy từ catalog model).
 *                   Asset không có tên thì dùng chính mã `assetId` để không bịa.
 */
export function buildLayerTaskDraft(
  scene: ConstructionScene,
  layer: ConstructionLayer,
  assetNames: Record<string, string> = {},
): LayerTaskDraft {
  const items = itemsOfLayer(scene, layer.id)
  const counts = new Map<string, number>()
  for (const item of items) {
    counts.set(item.assetId, (counts.get(item.assetId) ?? 0) + 1)
  }

  const assetList = [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([assetId, qty]) => `${qty} × ${assetNames[assetId] ?? assetId}`)
    .join(', ')

  const instructions = i18n.t('builder.layerInstructionTemplate', {
    layer: layer.name,
    count: items.length,
    items: assetList || i18n.t('builder.layerInstructionNoItems'),
  })

  return {
    title: i18n.t('builder.layerTaskTitle', { layer: layer.name }),
    instructions: String(instructions),
  }
}
