// 03/12/2026: chia sẻ công trình đang dựng thành **template dùng chung** cho toàn hệ thống.
//
// Người dựng (trưởng khu / ban hành giáo / ADMIN) đặt tên + mô tả rồi chọn chia sẻ ngay hoặc lưu nháp.
// Nội dung gửi lên là scene hiện tại (layers + items); server kiểm lại cấu trúc và chặn chia sẻ trùng
// nội dung (`SCENE_TEMPLATE_DUPLICATE`).
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Dialog } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { ApiError } from '@/lib/api'
import { useCreateSceneTemplate } from '@/features/sceneTemplates/api'
import { sceneToDto } from '../repository'
import type { ConstructionScene } from '../types'

export function ShareTemplateDialog({
  open,
  scene,
  defaultName,
  onClose,
  onShared,
}: {
  open: boolean
  scene: ConstructionScene
  defaultName: string
  onClose: () => void
  onShared: (message: string) => void
}) {
  const { t } = useTranslation()
  const create = useCreateSceneTemplate()
  const [name, setName] = useState(defaultName)
  const [description, setDescription] = useState('')
  const [publish, setPublish] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Mở lại hộp thoại cho khu vực khác → điền lại tên mặc định.
  useEffect(() => {
    if (open) {
      setName(defaultName)
      setDescription('')
      setPublish(true)
      setError(null)
    }
  }, [open, defaultName])

  const submit = async () => {
    setError(null)
    try {
      await create.mutateAsync({
        name: name.trim(),
        description: description.trim() ? description.trim() : null,
        scene: sceneToDto(scene),
        sourceWorkAreaId: scene.workAreaId,
        publish,
      })
      onShared(publish ? t('builder.shareTemplateDone') : t('builder.shareTemplateDraftDone'))
      onClose()
    } catch (cause) {
      // `ApiError.message` đã được dịch theo mã lỗi BE ở `lib/api.ts` → chỉ cần hiện ra.
      setError(cause instanceof ApiError ? cause.message : t('common.errorGeneric'))
    }
  }

  const tooManyItems = scene.items.length === 0

  return (
    <Dialog
      closeOnBackdrop={false}
      open={open}
      onClose={onClose}
      title={t('builder.shareTemplateTitle')}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button
            onClick={() => void submit()}
            disabled={create.isPending || name.trim().length === 0 || tooManyItems}
          >
            {create.isPending ? t('builder.sharingTemplate') : t('builder.shareTemplateConfirm')}
          </Button>
        </>
      }
    >
      <div className="space-y-3 text-sm">
        <p className="text-xs leading-snug text-muted-foreground">
          {t('builder.shareTemplateHint', {
            layers: scene.layers.length,
            items: scene.items.length,
          })}
        </p>

        <label className="block">
          <span className="mb-1 block text-xs font-semibold text-foreground">
            {t('builder.templateName')}
          </span>
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={120}
            className="h-9 w-full rounded-md border border-border bg-background px-2 text-sm focus-visible:border-primary focus-visible:outline-none"
          />
        </label>

        <label className="block">
          <span className="mb-1 block text-xs font-semibold text-foreground">
            {t('builder.templateDescription')}
          </span>
          <textarea
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            maxLength={500}
            rows={3}
            placeholder={t('builder.templateDescriptionPlaceholder')}
            className="w-full rounded-md border border-border bg-background px-2 py-1.5 text-sm focus-visible:border-primary focus-visible:outline-none"
          />
        </label>

        <label className="flex items-start gap-2 text-xs font-semibold text-foreground">
          <input
            type="checkbox"
            checked={publish}
            onChange={(event) => setPublish(event.target.checked)}
            className="mt-0.5 size-3.5 accent-brand-pine"
          />
          <span>
            {t('builder.templatePublish')}
            <span className="mt-0.5 block font-normal text-muted-foreground">
              {t('builder.templatePublishHint')}
            </span>
          </span>
        </label>

        {tooManyItems && (
          <p className="text-xs font-semibold text-destructive">{t('builder.templateEmptyScene')}</p>
        )}
        {error && <p className="text-xs font-semibold text-destructive">{error}</p>}
      </div>
    </Dialog>
  )
}
