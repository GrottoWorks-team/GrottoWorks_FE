// 02/12/2026: hàng đợi duyệt chi phiếu hoàn tiền vật tư (PARISH).
// MO nhập phiếu từ hoá đơn (work-area /tasks reimburse hoặc người khác tự mua) → PARISH duyệt thì sổ quỹ mới ghi Chi.
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CheckCircle2, Receipt, XCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { useToast } from '@/components/ui/toast'
import { formatVnd } from '@/lib/format'
import { useDecideSelfPurchase, useSelfPurchases, type SelfPurchaseReceiptDto } from '../selfPurchaseApi'

export function SelfPurchaseApprovalPanel({ seasonId }: { seasonId?: string }) {
  const { t } = useTranslation()
  const toast = useToast()
  const decide = useDecideSelfPurchase()
  const { data: receipts = [], isPending } = useSelfPurchases({ seasonId, size: 500 }, { enabled: Boolean(seasonId) })
  const [target, setTarget] = useState<{ receipt: SelfPurchaseReceiptDto; approve: boolean } | null>(null)
  const [note, setNote] = useState('')

  const pending = useMemo(
    () => receipts.filter((receipt) => (receipt.status ?? 'PENDING_APPROVAL') === 'PENDING_APPROVAL'),
    [receipts],
  )
  const pendingTotal = pending.reduce((sum, receipt) => sum + receipt.totalCost, 0)

  const submit = async () => {
    if (!target) return
    try {
      await decide.mutateAsync({ id: target.receipt.id, approve: target.approve, note: note.trim() || null })
      toast(t(target.approve ? 'features.selfPurchase.approved' : 'features.selfPurchase.rejected'))
      setTarget(null)
      setNote('')
    } catch (error) {
      toast(error instanceof Error ? error.message : t('common.error'), 'alert')
    }
  }

  if (!seasonId) return null

  return (
    <div className="rounded-card border border-border bg-card p-4">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <Receipt className="size-4 text-primary" />
          {t('features.selfPurchase.approvalTitle')}
        </p>
        <span className="tabular text-xs text-muted-foreground">
          {t('features.selfPurchase.approvalSummary', { count: pending.length, amount: formatVnd(pendingTotal) })}
        </span>
      </div>

      {isPending ? (
        <p className="py-4 text-center text-sm text-muted-foreground">{t('common.loading')}</p>
      ) : pending.length === 0 ? (
        <p className="py-4 text-center text-sm text-muted-foreground">{t('features.selfPurchase.approvalEmpty')}</p>
      ) : (
        <ul className="divide-y divide-border text-sm">
          {pending.map((receipt) => (
            <li key={receipt.id} className="flex flex-wrap items-center justify-between gap-3 py-2">
              <div className="min-w-0">
                <p className="truncate font-medium text-foreground">
                  {receipt.purchaseDate} · {receipt.buyerName}
                  {receipt.supplierName ? ` · ${receipt.supplierName}` : ''}
                </p>
                <p className="text-xs text-muted-foreground">
                  {t('features.selfPurchase.lineCount', { count: receipt.items.length })} ·{' '}
                  {receipt.source === 'TASK_LEADER_REIMBURSEMENT'
                    ? t('features.selfPurchase.sourceTaskLeader')
                    : receipt.source === 'VOLUNTEER_EMERGENCY'
                      ? t('features.selfPurchase.sourceEmergency')
                      : t('features.selfPurchase.sourceOfficer')}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="tabular font-semibold text-foreground">{formatVnd(receipt.totalCost)}</span>
                <Button
                  size="sm"
                  variant="outline"
                  className="border-destructive/40 text-destructive hover:bg-destructive/10"
                  onClick={() => {
                    setNote('')
                    setTarget({ receipt, approve: false })
                  }}
                >
                  <XCircle className="size-4" />
                  {t('features.selfPurchase.reject')}
                </Button>
                <Button
                  size="sm"
                  onClick={() => {
                    setNote('')
                    setTarget({ receipt, approve: true })
                  }}
                >
                  <CheckCircle2 className="size-4" />
                  {t('features.selfPurchase.approve')}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {target && (
        <Dialog
          closeOnBackdrop={false}
          open
          onClose={() => setTarget(null)}
          title={t(target.approve ? 'features.selfPurchase.approveTitle' : 'features.selfPurchase.rejectTitle', {
            amount: formatVnd(target.receipt.totalCost),
          })}
          footer={
            <>
              <Button variant="outline" onClick={() => setTarget(null)}>
                {t('common.cancel')}
              </Button>
              <Button
                onClick={() => void submit()}
                disabled={decide.isPending || (!target.approve && !note.trim())}
              >
                {t('common.save')}
              </Button>
            </>
          }
        >
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              {target.approve
                ? t('features.selfPurchase.approveHint', { payer: target.receipt.buyerName })
                : t('features.selfPurchase.rejectHint')}
            </p>
            <div>
              <Label htmlFor="self-purchase-decision">
                {t(target.approve ? 'features.selfPurchase.approveNote' : 'features.selfPurchase.rejectReason')}
              </Label>
              <Textarea
                id="self-purchase-decision"
                rows={3}
                maxLength={300}
                value={note}
                onChange={(event) => setNote(event.target.value)}
              />
            </div>
          </div>
        </Dialog>
      )}
    </div>
  )
}
