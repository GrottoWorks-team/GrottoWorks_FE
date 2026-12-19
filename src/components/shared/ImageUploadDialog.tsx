// 03/12/2026: tải ảnh phải qua hộp thoại — chọn ảnh, xem trước, rồi mới xác nhận tải.
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ImagePlus } from 'lucide-react'
import { Dialog } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'

interface ImageUploadDialogProps {
  open: boolean
  title?: string
  accept?: string
  busy?: boolean
  onClose: () => void
  onConfirm: (file: File) => void | Promise<void>
}

export function ImageUploadDialog({
  open,
  title,
  accept = 'image/*',
  busy = false,
  onClose,
  onConfirm,
}: ImageUploadDialogProps) {
  const { t } = useTranslation()
  const inputRef = useRef<HTMLInputElement | null>(null)
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)

  useEffect(() => {
    if (open) return
    setFile(null)
    setPreview(null)
  }, [open])

  useEffect(() => {
    if (!file || !file.type.startsWith('image/')) {
      setPreview(null)
      return
    }
    const url = URL.createObjectURL(file)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [file])

  const confirm = async () => {
    if (!file) return
    await onConfirm(file)
    setFile(null)
    setPreview(null)
  }

  return (
    <Dialog
      closeOnBackdrop={false}
      open={open}
      onClose={onClose}
      title={title ?? t('common.uploadTitle', { defaultValue: 'Tải ảnh lên' })}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={busy}>
            {t('common.cancel')}
          </Button>
          <Button onClick={() => void confirm()} disabled={!file || busy}>
            {busy
              ? t('common.loading')
              : t('common.confirmUpload', { defaultValue: 'Xác nhận tải lên' })}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <p className="text-xs text-muted-foreground">
          {t('common.uploadHint', {
            defaultValue: 'Chọn ảnh để xem trước, kiểm tra đúng ảnh rồi mới bấm xác nhận tải lên.',
          })}
        </p>
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          className="hidden"
          onChange={(event) => {
            const picked = event.target.files?.[0] ?? null
            setFile(picked)
            event.target.value = ''
          }}
        />
        <div className="flex flex-col items-center gap-2 rounded-md border border-dashed border-border bg-muted/20 p-3">
          {preview ? (
            <img
              src={preview}
              alt={file?.name ?? 'preview'}
              className="max-h-[260px] w-auto rounded-md object-contain"
            />
          ) : (
            <span className="grid size-16 place-items-center rounded-md bg-muted text-muted-foreground">
              <ImagePlus className="size-6" aria-hidden />
            </span>
          )}
          <span className="max-w-full truncate text-[11px] text-muted-foreground">
            {file ? file.name : t('common.noFileChosen', { defaultValue: 'Chưa chọn ảnh' })}
          </span>
          <Button type="button" variant="outline" size="sm" onClick={() => inputRef.current?.click()}>
            {file
              ? t('common.chooseAnotherImage', { defaultValue: 'Chọn ảnh khác' })
              : t('common.chooseImage', { defaultValue: 'Chọn ảnh' })}
          </Button>
        </div>
      </div>
    </Dialog>
  )
}
