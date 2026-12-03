import { describe, expect, it } from 'vitest'
import { hasAssetFormErrors, normalizeAssetCode, validateAssetForm } from './assetForm'
import type { AssetFormValues } from './assetForm'

const values = (patch: Partial<AssetFormValues> = {}): AssetFormValues => ({
  code: 'da-tang-01',
  name: 'Da tang',
  category: 'ket-cau',
  realWidthM: '1',
  realHeightM: '1',
  realDepthM: '1',
  license: '',
  sourceUrl: '',
  ...patch,
})

describe('normalizeAssetCode', () => {
  it('bo dau tieng Viet, khoang trang thanh gach ngang', () => {
    expect(normalizeAssetCode('Mẫu Test Khối Hộp')).toBe('mau-test-khoi-hop')
  })

  it('bo ky tu la, gach ngang lien tiep va gach o dau/cuoi', () => {
    expect(normalizeAssetCode('  --Đá!@#tảng__01-- ')).toBe('da-tang-01')
  })

  it('gioi han 50 ky tu', () => {
    expect(normalizeAssetCode('a'.repeat(80))).toHaveLength(50)
  })
})

describe('validateAssetForm', () => {
  it('form day du hop le', () => {
    expect(validateAssetForm(values())).toEqual({})
    expect(hasAssetFormErrors(validateAssetForm(values()))).toBe(false)
  })

  it('bao loi khi ma mau sai dinh dang', () => {
    const errors = validateAssetForm(values({ code: 'da_tang' }))
    expect(errors.code).toBe('designAssets.codeInvalid')
  })

  it('bat buoc ten va danh muc', () => {
    const errors = validateAssetForm(values({ name: '  ', category: '' }))
    expect(errors.name).toBe('designAssets.nameRequired')
    expect(errors.category).toBe('designAssets.categoryRequired')
  })

  it('kich thuoc phai > 0 va <= 500 m', () => {
    expect(validateAssetForm(values({ realWidthM: '0' })).width).toBe(
      'designAssets.dimensionInvalid',
    )
    expect(validateAssetForm(values({ realHeightM: 'abc' })).height).toBe(
      'designAssets.dimensionInvalid',
    )
    expect(validateAssetForm(values({ realDepthM: '900' })).depth).toBe(
      'designAssets.dimensionTooLarge',
    )
  })
})
