import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { useToast } from '@/components/ui/toast'
import { useCancelRequest, type PurchaseRequestDto } from '../api'

export function PurchaseCancelDialog({ request, onClose }: { request: PurchaseRequestDto; onClose: () => void }) {
  const { t } = useTranslation()
  const toast = useToast()
  const cancel = useCancelRequest()
  const confirm = async () => {
    try {
      await cancel.mutateAsync({ requestId: request.id, version: request.version })
      toast(t('features.purchases.cancelled'))
      onClose()
    } catch (error) {
      toast(error instanceof Error ? error.message : t('common.error'), 'alert')
    }
  }
  return (
    <Dialog open closeOnBackdrop={false} onClose={onClose} title={t('features.purchases.cancelRequest')}
      footer={<>
        <Button variant="outline" onClick={onClose}>{t('common.close')}</Button>
        <Button variant="destructive" disabled={cancel.isPending} onClick={() => void confirm()}>
          {t('features.purchases.cancelRequest')}
        </Button>
      </>}>
      <p>{t('features.purchases.cancelConfirm')}</p>
    </Dialog>
  )
}
