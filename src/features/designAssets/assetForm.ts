// 03/12/2026: chuẩn hoá + kiểm tra form "Thêm mẫu mới" của catalog 3D TRƯỚC khi gọi API.
//
// Lý do: BE trả 422 kèm mã `DESIGN_ASSET_CODE_INVALID` / `_NAME_INVALID` / `_CATEGORY_INVALID` /
// `_DIMENSION_INVALID` khi dữ liệu sai. Người dùng gõ mã có dấu (vd "mẫu test") sẽ bị 422 mà không
// hiểu vì sao, nên form tự bỏ dấu/đổi khoảng trắng thành `-` và chặn submit khi còn lỗi.

/** Bỏ dấu tiếng Việt + chỉ giữ `a-z0-9-` (khớp `DesignAsset.NormalizeCode` của BE). */
export function normalizeAssetCode(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50)
}

export type AssetFormField = 'code' | 'name' | 'category' | 'width' | 'height' | 'depth'

export interface AssetFormValues {
  code: string
  name: string
  category: string
  realWidthM: string
  realHeightM: string
  realDepthM: string
  license: string
  sourceUrl: string
}

/** Mã lỗi i18n theo từng trường; `null` = hợp lệ. */
export type AssetFormErrors = Partial<Record<AssetFormField | 'license' | 'sourceUrl', string>>

const DIMENSION_MAX_M = 500

function dimensionError(value: string): string | null {
  const parsed = Number(value)
  if (!Number.isFinite(parsed) || parsed <= 0) return 'designAssets.dimensionInvalid'
  if (parsed > DIMENSION_MAX_M) return 'designAssets.dimensionTooLarge'
  return null
}

export function validateAssetForm(values: AssetFormValues): AssetFormErrors {
  const errors: AssetFormErrors = {}

  if (!/^[a-z0-9][a-z0-9-]{1,49}$/.test(values.code.trim())) errors.code = 'designAssets.codeInvalid'
  if (values.name.trim().length === 0) errors.name = 'designAssets.nameRequired'
  if (values.name.trim().length > 120) errors.name = 'designAssets.nameTooLong'
  if (values.category.trim().length === 0) errors.category = 'designAssets.categoryRequired'
  if (values.category.trim().length > 60) errors.category = 'designAssets.categoryTooLong'

  for (const field of ['width', 'height', 'depth'] as const) {
    const value =
      field === 'width'
        ? values.realWidthM
        : field === 'height'
          ? values.realHeightM
          : values.realDepthM
    const error = dimensionError(value)
    if (error) errors[field] = error
  }

  if (values.license.trim().length > 120) errors.license = 'designAssets.licenseTooLong'
  if (values.sourceUrl.trim().length > 400) errors.sourceUrl = 'designAssets.sourceUrlTooLong'

  return errors
}

export function hasAssetFormErrors(errors: AssetFormErrors): boolean {
  return Object.keys(errors).length > 0
}
