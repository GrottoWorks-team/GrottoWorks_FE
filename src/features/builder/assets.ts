// Catalog asset của 3D Builder.
//
// 03/12/2026: BỎ toàn bộ model "local" (khối demo three.js + `public/models/manifest.json`).
// Thư viện giờ chỉ lấy từ **catalog mẫu 3D trên server** (`GET /api/v1/design-assets?status=PUBLISHED`):
//   • `id` = `code` của mẫu (scene lưu `assetId` = code nên mã phải ổn định),
//   • file `.glb` tải qua gateway `GET /api/v1/files/{id}/content` (kèm Bearer) để không phụ thuộc
//     CORS của bucket (R2 chưa cấu hình CORS),
//   • kích thước thật (mét) khai trong catalog dùng để chuẩn hoá model khi nạp.
// Catalog rỗng/lỗi mạng → thư viện trống và UI hiện gợi ý thêm mẫu (không bịa asset).
import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { api } from '@/lib/api'
import { getFileDownloadUrl, fileContentPath } from '@/features/files/api'
import type { DesignAssetDto } from '@/features/designAssets/api'
import type { AssetDefinition } from './types'

/**
 * Catalog mẫu `.glb` do ADMIN quản lý (`GET /api/v1/design-assets`).
 * Lỗi mạng/mất quyền → mảng rỗng (không bịa asset).
 */
export async function fetchCatalogAssets(): Promise<AssetDefinition[]> {
  const catalog = await api<DesignAssetDto[]>('/api/v1/design-assets?status=PUBLISHED')

  const resolved = await Promise.all(
    catalog.map(async (asset): Promise<AssetDefinition | null> => {
      try {
        // 03/12/2026: model tải qua gateway (`fileId`) — presigned URL của R2 không có CORS nên
        // GLTFLoader trong trình duyệt bị chặn. Thumbnail vẫn dùng presigned URL cho `<img>`.
        const thumbnail = asset.thumbnailFileId
          ? await getFileDownloadUrl(asset.thumbnailFileId).catch(() => null)
          : null
        return {
          id: asset.code,
          name: asset.name,
          category: asset.category,
          source: 'GLB' as const,
          url: fileContentPath(asset.glbFileId),
          fileId: asset.glbFileId,
          // 03/12/2026: kích thước thật để chuẩn hoá model về đúng mét khi nạp.
          realSize: [asset.realWidthM, asset.realHeightM, asset.realDepthM],
          ...(thumbnail?.downloadUrl ? { thumbnailUrl: thumbnail.downloadUrl } : {}),
        }
      } catch {
        // Một mẫu lỗi không được làm sập cả thư viện.
        return null
      }
    }),
  )

  return resolved.filter((asset): asset is AssetDefinition => asset !== null)
}

export const assetCatalogKey = ['builder', 'assets'] as const

export interface AssetCatalogState {
  assets: AssetDefinition[]
  byId: Map<string, AssetDefinition>
  isPending: boolean
  /** Catalog rỗng (đã tải xong) → UI hiện gợi ý thêm mẫu ở Catalog mẫu 3D. */
  isEmpty: boolean
}

/** Thư viện asset của builder — chỉ từ catalog trên server (không còn model local). */
export function useAssetCatalog(): AssetCatalogState {
  const { data: assets = [], isPending } = useQuery({
    queryKey: assetCatalogKey,
    queryFn: fetchCatalogAssets,
    staleTime: 5 * 60_000,
  })

  const byId = useMemo(() => new Map(assets.map((a) => [a.id, a])), [assets])

  return { assets, byId, isPending, isEmpty: !isPending && assets.length === 0 }
}
