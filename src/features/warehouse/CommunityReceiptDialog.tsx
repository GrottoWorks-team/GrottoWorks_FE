import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { api } from '@/lib/api'
import { useMaterialCatalog } from '@/features/materials/api'
import { Dialog } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useToast } from '@/components/ui/toast'

export function CommunityReceiptDialog({ seasonId, onClose }: { seasonId: string; onClose: () => void }) {
  const { t } = useTranslation()
  const toast = useToast()
  const qc = useQueryClient()
  const { data } = useMaterialCatalog({ page: 1, size: 100 })
  const [materialId, setMaterial] = useState('')
  const [quantity, setQuantity] = useState('1')
  const [note, setNote] = useState('')
  const save = useMutation({ mutationFn: () => api('/api/v1/community-inventory/receipts', {
    method: 'POST', body: JSON.stringify({ seasonId, materialId, quantity: Number(quantity), transactionDate: new Date().toISOString(), note: note || null }),
  }), onSuccess: () => qc.invalidateQueries({ queryKey: ['parish-warehouse'] }) })
  return <Dialog closeOnBackdrop={false} open onClose={onClose} title={t('warehouse.receipt')} footer={<Button form="community-receipt" type="submit" disabled={save.isPending}>{t('common.save')}</Button>}>
    <form id="community-receipt" className="space-y-4" onSubmit={async e => {
      e.preventDefault()
      try { await save.mutateAsync(); onClose() } catch (error) { toast(error instanceof Error ? error.message : t('common.error'), 'alert') }
    }}>
      <Label htmlFor="receipt-material">{t('warehouse.material')}</Label><select id="receipt-material" required value={materialId} onChange={e => setMaterial(e.target.value)}>
        <option value="">{t('features.areas.selectPlaceholder')}</option>
        {(data?.data ?? []).filter(m => m.status === 'ACTIVE').map(m => <option key={m.id} value={m.id}>{m.name} ({m.unit})</option>)}
      </select>
      <Label htmlFor="receipt-quantity">{t('warehouse.quantity')}</Label><Input id="receipt-quantity" type="number" min="0.001" step="any" required value={quantity} onChange={e => setQuantity(e.target.value)} />
      <Label htmlFor="receipt-note">{t('warehouse.note')}</Label><Input id="receipt-note" value={note} onChange={e => setNote(e.target.value)} />
      <p>{t('warehouse.receiptHint')}</p>
    </form>
  </Dialog>
}
