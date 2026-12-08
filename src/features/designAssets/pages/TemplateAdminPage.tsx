// 02/12/2026 (3D giai đoạn C): trang quản trị catalog mẫu model 3D.
//
// Chỉ quản trị hệ thống dùng được (BE trả 403 `DESIGN_ASSET_ADMIN_ONLY` cho người khác).
// Luồng: tải `.glb` (+ ảnh thumbnail tuỳ chọn) lên file service → tạo mẫu DRAFT kèm kích
// thước thật → PUBLISH để trình dựng 3D dùng được. Mẫu đã PUBLISHED là bất biến: muốn sửa
// nội dung phải tạo mẫu mới với `code` khác (scene đã lưu trỏ theo code).
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Boxes, Upload } from 'lucide-react'
import { PageHeader } from '@/components/shared/PageHeader'
import { EmptyState } from '@/components/shared/EmptyState'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { StatusTag } from '@/components/shared/StatusTag'
import { DetailDialog } from '@/components/shared/DetailDialog'
import { CLICKABLE_ROW, rowActivation } from '@/components/shared/rowActivation'
import { useToast } from '@/components/ui/toast'
import { uploadFile } from '@/features/files/api'
import { ApiError } from '@/lib/api'
import {
  ModelImportError,
  prepareModelFile,
  type ModelWarning,
} from '../modelImport'
import {
  hasAssetFormErrors,
  normalizeAssetCode,
  validateAssetForm,
} from '../assetForm'
import {
  useCreateDesignAsset,
  useDeprecateDesignAsset,
  useDesignAssets,
  usePublishDesignAsset,
} from '../api'

const SELECT_CLS =
  'w-full rounded-md border border-border bg-card px-3 py-2 text-sm'

interface FormState {
  code: string
  name: string
  category: string
  realWidthM: string
  realHeightM: string
  realDepthM: string
  license: string
  sourceUrl: string
}

const EMPTY_FORM: FormState = {
  code: '',
  name: '',
  category: '',
  realWidthM: '1',
  realHeightM: '1',
  realDepthM: '1',
  license: '',
  sourceUrl: '',
}

export default function TemplateAdminPage() {
  const { t } = useTranslation()
  const toast = useToast()
  const { data: assets = [], isPending, isError, error } = useDesignAssets()
  const create = useCreateDesignAsset()
  const publish = usePublishDesignAsset()
  const deprecate = useDeprecateDesignAsset()

  const [form, setForm] = useState<FormState>(EMPTY_FORM)
  // 03/12/2026: nhận cả `.obj` (+ `.mtl` + texture rời) — chuyển sang `.glb` ngay trong trình duyệt.
  const [modelFiles, setModelFiles] = useState<File[]>([])
  const [thumbnailFile, setThumbnailFile] = useState<File | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [converting, setConverting] = useState(false)
  const [detailAsset, setDetailAsset] = useState<(typeof assets)[number] | null>(null)

  const warningText = (warning: ModelWarning): string =>
    warning.code === 'OBJ_MISSING_TEXTURE'
      ? t('designAssets.objMissingTexture', { names: warning.names.join(', ') })
      : t('designAssets.modelHeavy', { mb: warning.mb })

  const importErrorText = (error: unknown): string => {
    if (error instanceof ModelImportError) {
      return t(`designAssets.${error.code}`, { defaultValue: t('designAssets.objFailed') })
    }
    return error instanceof ApiError
      ? t(`errors.${error.code}`, { defaultValue: error.message })
      : t('common.error')
  }

  const adminOnly = error instanceof ApiError && error.status === 403
  const set = (key: keyof FormState) => (event: { target: { value: string } }) =>
    setForm((current) => ({ ...current, [key]: event.target.value }))
  // Mã mẫu luôn được chuẩn hoá ngay khi gõ (bỏ dấu, khoảng trắng → `-`) để không bị BE trả 422
  // `DESIGN_ASSET_CODE_INVALID`.
  const setCode = (event: { target: { value: string } }) =>
    setForm((current) => ({ ...current, code: normalizeAssetCode(event.target.value) }))
  const formErrors = validateAssetForm(form)

  const onSubmit = async () => {
    if (modelFiles.length === 0) {
      toast(t('designAssets.needFile'), 'alert')
      return
    }
    if (hasAssetFormErrors(formErrors)) {
      // Chặn sớm: BE trả 422 cho các trường này.
      toast(t(Object.values(formErrors)[0] ?? 'common.error'), 'alert')
      return
    }

    setSubmitting(true)
    setConverting(true)
    try {
      // `.glb` dùng trực tiếp; `.obj` (+ `.mtl`, texture) được chuyển sang `.glb` tại đây.
      const prepared = await prepareModelFile(modelFiles)
      setConverting(false)
      for (const warning of prepared.warnings) toast(warningText(warning), 'alert')
      if (prepared.convertedFromObj && prepared.suggestedSize) {
        const [width, height, depth] = prepared.suggestedSize
        setForm((current) =>
          current.realWidthM === '1' && current.realHeightM === '1' && current.realDepthM === '1'
            ? {
                ...current,
                realWidthM: String(width),
                realHeightM: String(height),
                realDepthM: String(depth),
              }
            : current,
        )
      }

      const glb = await uploadFile(prepared.file, 'DESIGN_ASSET')
      const thumbnail = thumbnailFile ? await uploadFile(thumbnailFile, 'DESIGN_ASSET') : null
      await create.mutateAsync({
        code: form.code.trim(),
        name: form.name.trim(),
        category: form.category.trim(),
        glbFileId: glb.fileId,
        thumbnailFileId: thumbnail?.fileId ?? null,
        realWidthM: Number(form.realWidthM),
        realHeightM: Number(form.realHeightM),
        realDepthM: Number(form.realDepthM),
        license: form.license.trim() || null,
        sourceUrl: form.sourceUrl.trim() || null,
      })
      setForm(EMPTY_FORM)
      setModelFiles([])
      setThumbnailFile(null)
      toast(t('designAssets.created'))
    } catch (failure) {
      toast(importErrorText(failure), 'alert')
    } finally {
      setConverting(false)
      setSubmitting(false)
    }
  }

  return (
    <>
      <PageHeader title={t('designAssets.title')} sub={t('designAssets.sub')} />

      {adminOnly ? (
        <EmptyState text={t('designAssets.adminOnly')} />
      ) : (
        <div className="space-y-4">
          <Card className="space-y-3 p-4">
            <p className="lbl-mono flex items-center gap-1.5">
              <Upload className="size-4" aria-hidden />
              {t('designAssets.createTitle')}
            </p>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <Label htmlFor="asset-code">{t('designAssets.code')}</Label>
                <Input
                  id="asset-code"
                  value={form.code}
                  onChange={setCode}
                  placeholder="da-tang-01"
                />
                {formErrors.code ? (
                  <p className="mt-1 text-xs text-destructive">{t(formErrors.code)}</p>
                ) : (
                  <p className="mt-1 text-xs text-muted-foreground">{t('designAssets.codeHint')}</p>
                )}
              </div>
              <div>
                <Label htmlFor="asset-name">{t('designAssets.name')}</Label>
                <Input id="asset-name" value={form.name} onChange={set('name')} />
                {formErrors.name && (
                  <p className="mt-1 text-xs text-destructive">{t(formErrors.name)}</p>
                )}
              </div>
              <div>
                <Label htmlFor="asset-category">{t('designAssets.category')}</Label>
                <Input id="asset-category" value={form.category} onChange={set('category')} />
                {formErrors.category && (
                  <p className="mt-1 text-xs text-destructive">{t(formErrors.category)}</p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-5">
              <div>
                <Label htmlFor="asset-width">{t('designAssets.width')}</Label>
                <Input id="asset-width" value={form.realWidthM} onChange={set('realWidthM')} />
                {formErrors.width && (
                  <p className="mt-1 text-xs text-destructive">{t(formErrors.width)}</p>
                )}
              </div>
              <div>
                <Label htmlFor="asset-height">{t('designAssets.height')}</Label>
                <Input id="asset-height" value={form.realHeightM} onChange={set('realHeightM')} />
                {formErrors.height && (
                  <p className="mt-1 text-xs text-destructive">{t(formErrors.height)}</p>
                )}
              </div>
              <div>
                <Label htmlFor="asset-depth">{t('designAssets.depth')}</Label>
                <Input id="asset-depth" value={form.realDepthM} onChange={set('realDepthM')} />
                {formErrors.depth && (
                  <p className="mt-1 text-xs text-destructive">{t(formErrors.depth)}</p>
                )}
              </div>
              <div>
                <Label htmlFor="asset-license">{t('designAssets.license')}</Label>
                <Input id="asset-license" value={form.license} onChange={set('license')} />
              </div>
              <div>
                <Label htmlFor="asset-source">{t('designAssets.sourceUrl')}</Label>
                <Input id="asset-source" value={form.sourceUrl} onChange={set('sourceUrl')} />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="asset-glb">{t('designAssets.glbFile')} *</Label>
                <input
                  id="asset-glb"
                  type="file"
                  multiple
                  accept=".glb,.obj,.mtl,.png,.jpg,.jpeg,.webp,model/gltf-binary,image/*"
                  className={SELECT_CLS}
                  onChange={(event) => setModelFiles([...(event.target.files ?? [])])}
                />
                <p className="mt-1 text-xs text-muted-foreground">
                  {t('designAssets.modelFilesHint')}
                </p>
                {modelFiles.length > 0 && (
                  <p className="mt-1 break-all text-xs text-muted-foreground">
                    {modelFiles.map((file) => file.name).join(' · ')}
                  </p>
                )}
              </div>
              <div>
                <Label htmlFor="asset-thumb">{t('designAssets.thumbnail')}</Label>
                <input
                  id="asset-thumb"
                  type="file"
                  accept="image/*"
                  className={SELECT_CLS}
                  onChange={(event) => setThumbnailFile(event.target.files?.[0] ?? null)}
                />
              </div>
            </div>

            <div className="flex justify-end">
              <Button onClick={() => void onSubmit()} disabled={submitting || create.isPending}>
                {converting
                  ? t('designAssets.converting')
                  : submitting
                    ? t('designAssets.creating')
                    : t('designAssets.create')}
              </Button>
            </div>
          </Card>

          <Card className="p-4">
            <p className="lbl-mono mb-2 flex items-center gap-1.5">
              <Boxes className="size-4" aria-hidden />
              {t('designAssets.listTitle')}
            </p>

            {isPending ? (
              <p className="text-sm text-muted-foreground">{t('common.loading')}</p>
            ) : isError ? (
              <EmptyState text={t('common.error')} />
            ) : assets.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t('designAssets.empty')}</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border text-left text-xs text-muted-foreground">
                      <th className="py-1.5 pr-3">{t('designAssets.code')}</th>
                      <th className="py-1.5 pr-3">{t('designAssets.name')}</th>
                      <th className="py-1.5 pr-3">{t('designAssets.category')}</th>
                      <th className="py-1.5 pr-3">{t('designAssets.dimensions')}</th>
                      <th className="py-1.5 pr-3">{t('designAssets.statusLabel')}</th>
                      <th className="py-1.5" />
                    </tr>
                  </thead>
                  <tbody>
                    {assets.map((asset) => (
                      <tr
                        key={asset.id}
                        {...rowActivation(asset, setDetailAsset)}
                        className={`border-b border-border/60 ${CLICKABLE_ROW}`}
                      >
                        <td className="py-1.5 pr-3 font-mono text-xs">{asset.code}</td>
                        <td className="py-1.5 pr-3">{asset.name}</td>
                        <td className="py-1.5 pr-3">{asset.category}</td>
                        <td className="py-1.5 pr-3 text-xs text-muted-foreground">
                          {asset.realWidthM} × {asset.realHeightM} × {asset.realDepthM} m
                        </td>
                        <td className="py-1.5 pr-3">
                          <StatusTag status={asset.status} />
                        </td>
                        <td className="py-1.5 text-right">
                          {asset.status === 'DRAFT' ? (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => publish.mutate(asset.id)}
                              disabled={publish.isPending}
                            >
                              {t('designAssets.publish')}
                            </Button>
                          ) : asset.status === 'PUBLISHED' ? (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => deprecate.mutate(asset.id)}
                              disabled={deprecate.isPending}
                            >
                              {t('designAssets.deprecate')}
                            </Button>
                          ) : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      )}

      <DetailDialog
        open={detailAsset !== null}
        onClose={() => setDetailAsset(null)}
        title={t('designAssets.detailTitle')}
        subtitle={detailAsset?.code}
        fields={
          detailAsset
            ? [
                { label: t('designAssets.code'), value: detailAsset.code },
                { label: t('designAssets.name'), value: detailAsset.name },
                { label: t('designAssets.category'), value: detailAsset.category },
                {
                  label: t('designAssets.dimensions'),
                  value: `${detailAsset.realWidthM} × ${detailAsset.realHeightM} × ${detailAsset.realDepthM} m`,
                },
                { label: t('designAssets.statusLabel'), value: <StatusTag status={detailAsset.status} /> },
                { label: t('designAssets.license'), value: detailAsset.license || '—' },
                { label: t('designAssets.sourceUrl'), value: detailAsset.sourceUrl || '—' },
              ]
            : []
        }
      />
    </>
  )
}
