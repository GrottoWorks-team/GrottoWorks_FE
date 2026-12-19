// Gửi duyệt yêu cầu mua (F5) — BR-27: yêu cầu phải có "lý do mua" trước khi gửi duyệt.
// BE `POST /purchase-requests/{id}/submit` chỉ nhận `version` (không nhận reason) nên khi yêu cầu
// còn thiếu lý do, dialog lưu lý do bằng PATCH F4 (chỉ khi PLANNING) rồi mới submit.
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { useToast } from '@/components/ui/toast'
import { fieldErrorsOf, type FieldErrors } from '@/lib/apiFieldErrors'
import {
  useSendForApproval,
  useUpdatePurchaseRequest,
  type PurchaseRequestDto,
} from '../api'

const TEXTAREA_CLS =
  'mt-1 w-full rounded-md border border-border bg-card px-3 py-2 text-sm text-foreground transition-colors focus-visible:outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30'

const REASON_MAX = 2000

/** `mutateAsync` trả nguyên body `{ data, meta }`; lấy `version` mới sau PATCH nếu có. */
function versionOf(result: unknown): number | undefined {
  if (result === null || typeof result !== 'object') return undefined
  const body = result as { data?: { version?: unknown }; version?: unknown }
  const version = body.data?.version ?? body.version
  return typeof version === 'number' ? version : undefined
}

export function PurchaseSubmitDialog({
  request,
  onClose,
  onSubmitted,
}: {
  request: PurchaseRequestDto
  onClose: () => void
  onSubmitted?: () => void
}) {
  const { t } = useTranslation()
  const toast = useToast()
  const update = useUpdatePurchaseRequest()
  const send = useSendForApproval()

  const [reason, setReason] = useState(request.reason ?? '')
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})

  const trimmed = reason.trim()
  const isValid = trimmed.length >= 1 && trimmed.length <= REASON_MAX
  const pending = update.isPending || send.isPending

  const onConfirm = async () => {
    if (!isValid) return
    setFieldErrors({})

    try {
      let version: number | undefined = request.version
      if (trimmed !== (request.reason ?? '').trim()) {
        // BR-27: lý do phải nằm trong yêu cầu trước khi gửi duyệt → PATCH (F4) rồi submit (F5).
        const patched = await update.mutateAsync({
          requestId: request.id,
          payload: { version, reason: trimmed },
        })
        version = versionOf(patched)
      }

      await send.mutateAsync({ requestId: request.id, version })
      toast(t('features.purchases.sent', { code: request.id.slice(0, 8) }))
      onSubmitted?.()
      onClose()
    } catch (error) {
      const errors = fieldErrorsOf(error)
      setFieldErrors(errors)
      if (Object.keys(errors).length === 0) {
        toast(error instanceof Error ? error.message : t('common.error'), 'alert')
      }
    }
  }

  return (
    <Dialog
      closeOnBackdrop={false}
      open
      onClose={onClose}
      title={t('features.purchases.submitReasonTitle', { code: request.id.slice(0, 8) })}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button
            id="btn-confirm-submit-purchase-request"
            disabled={!isValid || pending}
            onClick={() => void onConfirm()}
          >
            {t('features.purchases.send')}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <p className="text-sm text-muted-foreground">{t('features.purchases.submitReasonHint')}</p>
        <div>
          <Label htmlFor="submit-reason">{t('features.purchases.reasonLabel')} *</Label>
          <textarea
            id="submit-reason"
            rows={3}
            className={TEXTAREA_CLS}
            placeholder={t('features.purchases.reasonLabel')}
            maxLength={REASON_MAX}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
          {!trimmed ? (
            <p className="mt-1 text-xs font-semibold text-destructive">
              {t('features.purchases.reasonRequired')}
            </p>
          ) : null}
          <p className="mt-1 text-right text-[11px] text-muted-foreground">
            {trimmed.length}/{REASON_MAX}
          </p>
        </div>
        {Object.keys(fieldErrors).length > 0 && (
          <ul className="list-disc space-y-0.5 pl-4 text-xs text-destructive">
            {[...new Set(Object.values(fieldErrors))].map((message, index) => (
              <li key={index}>{message}</li>
            ))}
          </ul>
        )}
      </div>
    </Dialog>
  )
}
