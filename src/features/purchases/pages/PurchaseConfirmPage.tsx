// Nhận hàng (/material-officer/purchases-confirm) — MO xác nhận số usable/unusable
// của từng lần mua; kho chỉ tăng sau bước này (BR-26). Dữ liệu mua nằm trong
// chi tiết đề nghị mua (`purchases`), không có endpoint list riêng.
// Bố cục/màu/cỡ chữ theo bản thiết kế Pen "Vật tư — Xác Nhận Mua".
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { MessageSquareWarning, PackageCheck, Paperclip } from 'lucide-react'
import { PageHeader } from '@/components/shared/PageHeader'
import { EmptyState } from '@/components/shared/EmptyState'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { InlineAlert } from '@/components/ui/inline-alert'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useToast } from '@/components/ui/toast'
import { fieldError, fieldErrorsOf, type FieldErrors } from '@/lib/apiFieldErrors'
import { viDate, formatVnd } from '@/lib/format'
import { cn } from '@/lib/utils'
import {
  openPurchaseReceipt,
  useConfirmPurchaseDelivery,
  usePurchaseRequest,
  usePurchaseRequests,
  useRequestPurchaseInfo,
  type PurchaseDto,
  type PurchaseRequestDto,
} from '../api'
import { isOverrunPending } from '../overrun'
import { useSeasonLocked } from '@/features/season/season-context'

const CONFIRMABLE = new Set(['SUBMITTED', 'NEEDS_INFO'])
const TH = 'whitespace-nowrap font-mono text-[9px] font-semibold uppercase tracking-[1px] text-[#8C9F94]'

const PILL: Record<string, string> = {
  PLANNING: 'border-[#EDD9A6] bg-[#FCF3DE] text-[#9A6A0C]',
  BUYER_ASSIGNED: 'border-[#EDD9A6] bg-[#FCF3DE] text-[#9A6A0C]',
  PURCHASED: 'border-[#DDE8D6] bg-[#EDF4EA] text-[#3F7F5B]',
  PARTIALLY_RECEIVED: 'border-[#EDD9A6] bg-[#FCF3DE] text-[#9A6A0C]',
  SUBMITTED: 'border-[#EDD9A6] bg-[#FCF3DE] text-[#9A6A0C]',
  NEEDS_INFO: 'border-[#EFCFC7] bg-[#FBEDEA] text-[#A33F37]',
  CONFIRMED: 'border-[#CBE3D2] bg-[#E9F4EC] text-[#1B6B45]',
  RECEIVED: 'border-[#CBE3D2] bg-[#E9F4EC] text-[#1B6B45]',
  COMPLETED: 'border-[#CBE3D2] bg-[#E9F4EC] text-[#1B6B45]',
  CANCELLED: 'border-[#E4EAE0] bg-[#F3F6F1] text-[#6B8175]',
}

const statusLabel = (t: (k: string) => string, status: string) => {
  const key = `status.${status}`
  const label = t(key)
  return label === key ? status : label
}

function ConfirmDialog({
  request,
  purchase,
  onClose,
}: {
  request: PurchaseRequestDto
  purchase: PurchaseDto
  onClose: () => void
}) {
  const { t } = useTranslation()
  const toast = useToast()
  const confirm = useConfirmPurchaseDelivery()
  // 05/12/2026: mùa đã chốt → BE chặn xác nhận nhận hàng (SEASON_CLOSED).
  const seasonLocked = useSeasonLocked()
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [lines, setLines] = useState<Record<string, { usable: string; unusable: string }>>(() =>
    Object.fromEntries(
      purchase.items.map((item) => [item.id, { usable: String(item.purchasedQuantity), unusable: '0' }]),
    ),
  )

  const submit = async () => {
    setFieldErrors({})
    try {
      await confirm.mutateAsync({
        purchaseId: purchase.id,
        version: purchase.version,
        items: purchase.items.map((item) => ({
          purchaseItemId: item.id,
          receivedUsableQuantity: Number(lines[item.id]?.usable ?? 0),
          receivedUnusableQuantity: Number(lines[item.id]?.unusable ?? 0),
        })),
      })
      toast(t('features.purchases.deliveryConfirmed'))
      onClose()
    } catch (error) {
      const errors = fieldErrorsOf(error)
      setFieldErrors(errors)
      if (Object.keys(errors).length === 0) {
        toast(error instanceof Error ? error.message : t('common.error'), 'alert')
      }
    }
  }

  // BE chặn 2 trường hợp này ở ConfirmDelivery: thiếu hoá đơn (PURCHASE_RECEIPT_REQUIRED)
  // và vượt dự toán chưa duyệt (PURCHASE_COST_OVERRUN_NOT_APPROVED, BR-32).
  const overrunPending = isOverrunPending(request, purchase)
  const missingReceipt = purchase.receiptFileIds.length === 0

  return (
    <Dialog
      open
      onClose={onClose}
      title={t('features.purchases.deliveryTitle')}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button
            onClick={submit}
            disabled={confirm.isPending || overrunPending || missingReceipt || seasonLocked}
            title={
              overrunPending
                ? t('features.purchases.overrunPending')
                : missingReceipt
                  ? t('features.purchases.receiptRequired')
                  : undefined
            }
          >
            {t('common.save')}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        {Object.keys(fieldErrors).length > 0 && (
          <InlineAlert tone="alert" title={t('common.serverFieldErrors')}>
            <ul className="list-disc space-y-0.5 pl-4">
              {[...new Set(Object.values(fieldErrors))].map((message, index) => (
                <li key={index}>{message}</li>
              ))}
            </ul>
          </InlineAlert>
        )}
        {overrunPending && (
          <p className="rounded-md bg-status-dangerBg p-2 text-xs font-semibold text-status-dangerText">
            {t('features.purchases.overrunPending')}
          </p>
        )}
        {missingReceipt && (
          <p className="rounded-md bg-status-dangerBg p-2 text-xs font-semibold text-status-dangerText">
            {t('features.purchases.receiptRequired')}
          </p>
        )}
        {purchase.items.map((item) => (
          <div key={item.id} className="rounded-md border border-border/60 p-3">
            <p className="text-sm font-semibold text-foreground">
              {item.materialName} <span className="text-xs font-normal text-muted-foreground">({item.unit})</span>
            </p>
            <p className="mb-2 text-xs text-muted-foreground">
              {t('features.purchases.boughtQty', { n: item.purchasedQuantity })}
            </p>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label htmlFor={`usable-${item.id}`}>{t('features.purchases.usable')}</Label>
                <Input
                  id={`usable-${item.id}`}
                  type="number"
                  min={0}
                  value={lines[item.id]?.usable ?? ''}
                  onChange={(e) =>
                    setLines((prev) => ({ ...prev, [item.id]: { ...prev[item.id], usable: e.target.value } }))
                  }
                />
                {fieldError(
                  fieldErrors,
                  `items[${purchase.items.indexOf(item)}].receivedUsableQuantity`,
                  `receivedUsableQuantity`,
                ) ? (
                  <p className="mt-1 text-[11px] text-destructive">
                    {fieldError(
                      fieldErrors,
                      `items[${purchase.items.indexOf(item)}].receivedUsableQuantity`,
                      `receivedUsableQuantity`,
                    )}
                  </p>
                ) : null}
              </div>
              <div>
                <Label htmlFor={`unusable-${item.id}`}>{t('features.purchases.unusable')}</Label>
                <Input
                  id={`unusable-${item.id}`}
                  type="number"
                  min={0}
                  value={lines[item.id]?.unusable ?? '0'}
                  onChange={(e) =>
                    setLines((prev) => ({ ...prev, [item.id]: { ...prev[item.id], unusable: e.target.value } }))
                  }
                />
              </div>
            </div>
          </div>
        ))}
      </div>
    </Dialog>
  )
}

function RequestInfoDialog({ purchase, onClose }: { purchase: PurchaseDto; onClose: () => void }) {
  const { t } = useTranslation()
  const toast = useToast()
  const request = useRequestPurchaseInfo()
  const [reason, setReason] = useState('')

  const submit = async () => {
    if (!reason.trim()) {
      toast(t('features.purchases.reasonRequired'), 'alert')
      return
    }
    try {
      await request.mutateAsync({ purchaseId: purchase.id, version: purchase.version, reason: reason.trim() })
      toast(t('features.purchases.infoRequested'))
      onClose()
    } catch {
      toast(t('common.error'), 'alert')
    }
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title={t('features.purchases.requestInfoTitle')}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button onClick={submit} disabled={request.isPending}>
            {t('common.save')}
          </Button>
        </>
      }
    >
      <Label htmlFor="info-reason">{t('features.purchases.reason')}</Label>
      <Input id="info-reason" value={reason} onChange={(e) => setReason(e.target.value)} />
    </Dialog>
  )
}

/** Mỗi lần mua là một dòng của bảng — Pen gộp mọi đề nghị đã duyệt vào một bảng. */
function RequestPurchaseRows({ request }: { request: PurchaseRequestDto }) {
  const { t } = useTranslation()
  const toast = useToast()
  const { data: detail, isPending } = usePurchaseRequest(request.id)
  const purchases = useMemo(() => detail?.purchases ?? [], [detail])
  const [confirming, setConfirming] = useState<PurchaseDto | null>(null)
  const [requesting, setRequesting] = useState<PurchaseDto | null>(null)

  if (isPending) {
    return (
      <li className="border-b border-[#F0F4EC] px-4 py-[10px] font-mono text-[10px] text-[#8AA298]">
        {t('common.loading')}
      </li>
    )
  }

  if (purchases.length === 0) {
    return (
      <li className="flex items-center gap-3 border-b border-[#F0F4EC] px-4 py-[11px]">
        <span className="w-[96px] shrink-0 rounded-[5px] bg-[#F3F6F1] px-[6px] py-[2px] font-mono text-[9px] font-bold text-[#52705F]">
          #{request.id.slice(0, 8)}
        </span>
        <span className="min-w-0 flex-1 truncate text-[11.5px] font-semibold text-[#0B2E1F]">
          {request.workAreaName || '—'}
        </span>
        <span className="min-w-0 flex-1 truncate text-[10.5px] text-[#A3B4A9]">
          {t('features.purchases.noPurchases')}
        </span>
        <span className="w-[120px] shrink-0" />
        <span className="w-[110px] shrink-0" />
        <span className="w-[100px] shrink-0" />
      </li>
    )
  }

  return (
    <>
      {purchases.map((purchase) => {
        const canAct = CONFIRMABLE.has(purchase.status)
        return (
          <li
            key={purchase.id}
            className="flex w-full items-center gap-3 border-b border-[#F0F4EC] px-4 py-[11px] last:border-0"
          >
            <span className="w-[96px] shrink-0 rounded-[5px] bg-[#F3F6F1] px-[6px] py-[2px] font-mono text-[9px] font-bold text-[#52705F]">
              #{purchase.id.slice(0, 8)}
            </span>
            <span className="min-w-0 flex-1 truncate text-[11.5px] font-semibold text-[#0B2E1F]">
              {request.workAreaName || '—'}
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-[11px] text-[#233A2E]">
                {purchase.items[0]
                  ? `${purchase.items[0].materialName} (${purchase.items[0].unit}) · ${purchase.items[0].purchasedQuantity}`
                  : '—'}
              </span>
              <span className="truncate font-mono text-[9px] text-[#A3B4A9]">
                {purchase.supplierName || '—'} · {viDate(purchase.purchaseDate)}
              </span>
            </span>
            <span className="w-[120px] shrink-0 text-right font-mono text-[11px] font-bold text-[#0B2E1F]">
              {formatVnd(purchase.totalCost.amount)}
            </span>
            <span className="flex w-[110px] shrink-0 flex-col gap-[3px]">
              <span
                className={cn(
                  'inline-flex w-fit items-center rounded-full border px-[9px] py-1 text-[10px] font-semibold',
                  PILL[purchase.status] ?? 'border-[#E4EAE0] bg-[#F3F6F1] text-[#6B8175]',
                )}
              >
                {statusLabel(t, purchase.status)}
              </span>
              {isOverrunPending(request, purchase) && (
                <span className="text-[9px] font-semibold text-[#A33F37]">{t('features.purchases.overrun')}</span>
              )}
            </span>
            <span className="flex w-[100px] shrink-0 items-center justify-end gap-[4px]">
              {purchase.receiptFileIds.length > 0 && (
                <button
                  type="button"
                  title={t('features.purchases.receipts')}
                  aria-label={t('features.purchases.receipts')}
                  onClick={async () => {
                    try {
                      await openPurchaseReceipt(purchase.id, purchase.receiptFileIds[0])
                    } catch {
                      toast(t('common.error'), 'alert')
                    }
                  }}
                  className="grid size-6 place-items-center rounded-[7px] text-[#5C7468] transition-colors hover:bg-[#EDF4EA] hover:text-[#0A5C36]"
                >
                  <Paperclip className="size-[11px]" aria-hidden />
                </button>
              )}
              {canAct && (
                <>
                  <button
                    type="button"
                    title={t('features.purchases.requestInfo')}
                    aria-label={t('features.purchases.requestInfo')}
                    onClick={() => setRequesting(purchase)}
                    className="grid size-6 place-items-center rounded-[7px] border border-[#E7EEE3] bg-white text-[#8A6412] transition-colors hover:bg-[#FCF3DE]"
                  >
                    <MessageSquareWarning className="size-[11px]" aria-hidden />
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirming(purchase)}
                    className="flex h-6 items-center gap-[4px] whitespace-nowrap rounded-[7px] bg-[#0A5C36] px-2 text-[9.5px] font-bold text-white transition-colors hover:bg-[#0D7344]"
                  >
                    <PackageCheck className="size-[11px]" aria-hidden />
                    {t('features.purchases.confirmDelivery')}
                  </button>
                </>
              )}
            </span>
          </li>
        )
      })}
      {confirming && (
        <ConfirmDialog request={request} purchase={confirming} onClose={() => setConfirming(null)} />
      )}
      {requesting && <RequestInfoDialog purchase={requesting} onClose={() => setRequesting(null)} />}
    </>
  )
}

export default function PurchaseConfirmPage() {
  const { t } = useTranslation()
  const { data: requests = [], isPending } = usePurchaseRequests({ size: 100 })
  const relevant = requests.filter((r) =>
    ['APPROVED', 'BUYER_ASSIGNED', 'PURCHASED', 'PARTIALLY_RECEIVED'].includes(r.status),
  )

  return (
    <div>
      <PageHeader title={t('features.purchases.confirmTitle')} sub={t('features.purchases.confirmSub')} />

      <section className="w-full overflow-hidden rounded-[16px] border border-[#E3EAE0] bg-white shadow-[0px_1px_2px_#06281B0A]">
        <div className="flex w-full items-center justify-between gap-3 px-4 py-[14px]">
          <span className="text-[9.5px] font-semibold uppercase tracking-[1.1px] text-[#8C9F94]">
            {t('features.purchases.confirmCardHead', { defaultValue: 'Đề nghị đã duyệt' })}
          </span>
          <span className="flex w-fit items-center rounded-full bg-[#F7F4E7] px-[9px] py-1 text-[10px] font-bold text-[#9A6A0C]">
            {t('features.purchases.confirmChip', {
              defaultValue: '{{count}} đề nghị',
              count: relevant.length,
            })}
          </span>
        </div>
        <div className="h-px w-full bg-[#ECF1E9]" />
        <div className="flex w-full items-center gap-3 bg-[#F7F9F5] px-4 py-[10px]">
          <span className={cn(TH, 'w-[96px] shrink-0')}>{t('features.purchases.code')}</span>
          <span className={cn(TH, 'min-w-0 flex-1')}>{t('features.purchases.area')}</span>
          <span className={cn(TH, 'min-w-0 flex-1')}>
            {t('features.purchases.buyerSupplier', { defaultValue: 'Người mua · nhà cung cấp' })}
          </span>
          <span className={cn(TH, 'w-[120px] shrink-0 text-right')}>{t('features.purchases.amount')}</span>
          <span className={cn(TH, 'w-[110px] shrink-0')}>{t('common.status')}</span>
          <span className={cn(TH, 'w-[100px] shrink-0 text-right')}>{t('common.actions')}</span>
        </div>

        {isPending ? (
          <p className="py-10 text-center font-mono text-xs text-[#8AA298]">{t('common.loading')}</p>
        ) : relevant.length === 0 ? (
          <div className="py-8">
            <EmptyState text={t('features.purchases.noApproved')} />
          </div>
        ) : (
          <ul className="flex w-full flex-col">
            {relevant.map((request) => (
              <RequestPurchaseRows key={request.id} request={request} />
            ))}
          </ul>
        )}

        <div className="flex w-full items-center justify-between border-t border-[#ECF1E9] px-4 py-[11px]">
          <span className="text-[10.5px] text-[#96AAA0]">
            {t('features.purchases.confirmHint', {
              defaultValue: 'Chỉ sau bước xác nhận này kho mới tăng (BR-26).',
            })}
          </span>
        </div>
      </section>
    </div>
  )
}
