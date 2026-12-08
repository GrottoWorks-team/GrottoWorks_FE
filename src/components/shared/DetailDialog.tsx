import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'

export interface DetailField {
  label: string
  value: ReactNode
}

/**
 * 08/12/2026: khung chi tiết dùng chung cho các bảng danh sách — bấm một dòng là xem đủ
 * trường của bản ghi; bảng con (dòng vật tư, hạng mục…) truyền qua `children`.
 */
export function DetailDialog({
  open,
  onClose,
  title,
  subtitle,
  fields = [],
  children,
  size = 'lg',
}: {
  open: boolean
  onClose: () => void
  title: string
  subtitle?: ReactNode
  fields?: DetailField[]
  children?: ReactNode
  size?: 'sm' | 'md' | 'lg' | 'xl'
}) {
  const { t } = useTranslation()
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={title}
      size={size}
      footer={
        <Button variant="outline" onClick={onClose}>
          {t('common.close')}
        </Button>
      }
    >
      <div className="space-y-4 text-[#2C463A]">
        {subtitle ? <p className="text-xs text-muted-foreground">{subtitle}</p> : null}
        {fields.length > 0 ? (
          <dl className="grid gap-x-4 gap-y-2 sm:grid-cols-2">
            {fields.map((field) => (
              <div key={field.label} className="min-w-0">
                <dt className="font-mono text-[9.5px] font-semibold uppercase tracking-[1px] text-[#8C9F94]">
                  {field.label}
                </dt>
                <dd className="truncate text-[12.5px] text-[#2C463A]">{field.value ?? '—'}</dd>
              </div>
            ))}
          </dl>
        ) : null}
        {children}
      </div>
    </Dialog>
  )
}
