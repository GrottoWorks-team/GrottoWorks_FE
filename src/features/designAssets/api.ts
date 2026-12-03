// 02/12/2026 (3D giai đoạn C): catalog mẫu model 3D do ADMIN quản lý.
//
// Trước đây trình dựng chỉ có primitive demo. Nay mẫu `.glb` được đăng ký trong
// catalog (`design_asset`) kèm kích thước thật + trạng thái; file nằm ở file service
// với purpose `DESIGN_ASSET`, trình dựng tải qua presigned download URL.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/api'

export type DesignAssetStatus = 'DRAFT' | 'PUBLISHED' | 'DEPRECATED'

export interface DesignAssetDto {
  id: string
  code: string
  name: string
  category: string
  glbFileId: string
  thumbnailFileId?: string | null
  realWidthM: number
  realHeightM: number
  realDepthM: number
  anchor: string
  license?: string | null
  sourceUrl?: string | null
  status: DesignAssetStatus
  version: number
  createdByUserId: string
  createdAt: string
  updatedAt?: string | null
}

export interface CreateDesignAssetInput {
  code: string
  name: string
  category: string
  glbFileId: string
  thumbnailFileId?: string | null
  realWidthM: number
  realHeightM: number
  realDepthM: number
  license?: string | null
  sourceUrl?: string | null
}

export const designAssetKeys = {
  all: ['design-assets'] as const,
  list: (status?: DesignAssetStatus) => ['design-assets', status ?? 'ALL'] as const,
}

/** `GET /api/v1/design-assets` — ADMIN thấy tất cả; vai trò khác chỉ thấy PUBLISHED. */
export function useDesignAssets(status?: DesignAssetStatus) {
  const suffix = status ? `?status=${status}` : ''
  return useQuery({
    queryKey: designAssetKeys.list(status),
    queryFn: () => api<DesignAssetDto[]>(`/api/v1/design-assets${suffix}`),
    staleTime: 60_000,
  })
}

/** `POST /api/v1/design-assets` (ADMIN) — tạo mẫu DRAFT từ file `.glb` đã upload. */
export function useCreateDesignAsset() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: CreateDesignAssetInput) =>
      api<DesignAssetDto>('/api/v1/design-assets', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: designAssetKeys.all }),
  })
}

function useAssetStatusMutation(action: 'publish' | 'deprecate') {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (assetId: string) =>
      api<DesignAssetDto>(`/api/v1/design-assets/${assetId}/${action}`, { method: 'POST' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: designAssetKeys.all }),
  })
}

export function usePublishDesignAsset() {
  return useAssetStatusMutation('publish')
}

export function useDeprecateDesignAsset() {
  return useAssetStatusMutation('deprecate')
}
