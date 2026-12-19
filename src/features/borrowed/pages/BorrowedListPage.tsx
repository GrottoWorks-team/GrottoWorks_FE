// Đồ mượn (/material-officer/borrowed) — BE Resource.
// MO nhận/từ chối chào cho mượn, xác nhận đã nhận đồ, ghi trả và sự cố.
// Volunteer tạo chào cho mượn trên app mobile nên web không có form tạo.
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CheckCircle2, PackageOpen, RotateCcw, ShieldAlert, X } from 'lucide-react'
import { PageHeader } from '@/components/shared/PageHeader'
import { DetailDialog } from '@/components/shared/DetailDialog'
import { CLICKABLE_ROW, rowActivation } from '@/components/shared/rowActivation'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useToast } from '@/components/ui/toast'
import { useScopedAreas } from '@/features/areas/api'
import { useMaterials } from '@/features/materials/api'
import { ApiError } from '@/lib/api'
import { viDate } from '@/lib/format'
import {
  useAcceptLoanOffer,
  useAssignBorrowedItem,
  useBorrowedIncident,
  useBorrowedItems,
  useIssueBorrowedItem,
  useLoanOffers,
  useOverdueBorrowedItems,
  useRejectLoanOffer,
  useReturnBorrowedItem,
} from '../api'
import type { BorrowedItem, ReturnCondition } from '@/types'

const SELECT_CLS =
  'mt-1 flex h-10 w-full rounded-md border border-border bg-card px-3 py-2 text-sm text-foreground transition-colors focus-visible:outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30'

function AcceptDialog({ offer, onClose }: { offer: BorrowedItem; onClose: () => void }) {
  const { t } = useTranslation()
  const toast = useToast()
  const { data: areas = [] } = useScopedAreas()
  const { data: materials = [] } = useMaterials()
  const accept = useAcceptLoanOffer()
  const [areaId, setAreaId] = useState(offer.workAreaId ?? '')
  const [returnDate, setReturnDate] = useState(offer.expectedReturnDate)
  const [materialId, setMaterialId] = useState('')

  const submit = async () => {
    try {
      await accept.mutateAsync({
        offerId: offer.id,
        version: offer.version,
        workAreaId: areaId || undefined,
        expectedReturnDate: returnDate || undefined,
        materialId: materialId || null,
      })
      toast(t('features.borrowed.accepted'))
      onClose()
    } catch {
      toast(t('common.error'), 'alert')
    }
  }

  return (
    <Dialog
      closeOnBackdrop={false}
      open
      onClose={onClose}
      title={t('features.borrowed.acceptTitle')}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button onClick={submit} disabled={accept.isPending}>
            {t('common.save')}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <div>
          <Label htmlFor="accept-area">{t('features.borrowed.area')}</Label>
          <select id="accept-area" className={SELECT_CLS} value={areaId} onChange={(e) => setAreaId(e.target.value)}>
            <option value="">{t('features.tasks.selectPlaceholder')}</option>
            {areas.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <Label htmlFor="accept-return">{t('features.borrowed.expectedReturn')}</Label>
          <Input id="accept-return" type="date" value={returnDate} onChange={(e) => setReturnDate(e.target.value)} />
        </div>
        <div>
          <Label htmlFor="accept-material">{t('features.borrowed.materialLink')}</Label>
          <select
            id="accept-material"
            className={SELECT_CLS}
            value={materialId}
            onChange={(e) => setMaterialId(e.target.value)}
          >
            <option value="">{t('features.borrowed.materialNone')}</option>
            {materials.map((material) => (
              <option key={material.id} value={material.id}>
                {material.name} ({material.unit})
              </option>
            ))}
          </select>
          <p className="mt-1 text-[11px] text-muted-foreground">{t('features.borrowed.materialHint')}</p>
        </div>
      </div>
    </Dialog>
  )
}

function ReasonDialog({
  title,
  onClose,
  onSubmit,
}: {
  title: string
  onClose: () => void
  onSubmit: (reason: string) => Promise<void>
}) {
  const { t } = useTranslation()
  const [reason, setReason] = useState('')
  return (
    <Dialog
      closeOnBackdrop={false}
      open
      onClose={onClose}
      title={title}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button
            variant="destructive"
            onClick={() => {
              void onSubmit(reason).then(onClose)
            }}
          >
            {t('common.confirm')}
          </Button>
        </>
      }
    >
      <Label htmlFor="reason">{t('features.borrowed.reason')}</Label>
      <Input id="reason" value={reason} onChange={(e) => setReason(e.target.value)} />
      <p className="mt-1 text-xs text-muted-foreground">{t('features.borrowed.reasonHint')}</p>
    </Dialog>
  )
}

function ReturnDialog({ item, onClose }: { item: BorrowedItem; onClose: () => void }) {
  const { t } = useTranslation()
  const toast = useToast()
  const ret = useReturnBorrowedItem()
  const [condition, setCondition] = useState<ReturnCondition | ''>('')
  const [qty, setQty] = useState(String(item.quantity))
  const [note, setNote] = useState('')

  const submit = async () => {
    if (!condition) return
    try {
      await ret.mutateAsync({
        itemId: item.id,
        condition,
        returnedQuantity: Number(qty),
        note: note || undefined,
      })
      toast(t('features.borrowed.returned', { name: item.itemName }))
      onClose()
    } catch {
      toast(t('common.error'), 'alert')
    }
  }

  return (
    <Dialog
      closeOnBackdrop={false}
      open
      onClose={onClose}
      title={t('features.borrowed.returnTitle')}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button onClick={submit} disabled={ret.isPending || !condition || Number(qty) <= 0}>
            {t('common.save')}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <div>
          <Label htmlFor="return-condition">{t('features.borrowed.condition')}</Label>
          <select
            id="return-condition"
            className={SELECT_CLS}
            value={condition}
            onChange={(e) => setCondition(e.target.value as ReturnCondition | '')}
          >
            <option value="">{t('features.borrowed.chooseCondition')}</option>
            <option value="GOOD">{t('features.borrowed.condition.GOOD')}</option>
            <option value="DAMAGED">{t('features.borrowed.condition.DAMAGED')}</option>
            <option value="LOST">{t('features.borrowed.condition.LOST')}</option>
          </select>
        </div>
        <div>
          <Label htmlFor="return-qty">{t('features.borrowed.returnedQty')}</Label>
          <Input id="return-qty" type="number" min={0} value={qty} onChange={(e) => setQty(e.target.value)} />
        </div>
        <div>
          <Label htmlFor="return-note">{t('features.purchases.note')}</Label>
          <Input id="return-note" value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
      </div>
    </Dialog>
  )
}

function IncidentDialog({ item, onClose }: { item: BorrowedItem; onClose: () => void }) {
  const { t } = useTranslation()
  const toast = useToast()
  const incident = useBorrowedIncident()
  const [condition, setCondition] = useState<ReturnCondition>('DAMAGED')
  const [qty, setQty] = useState('1')
  const [description, setDescription] = useState('')

  const submit = async () => {
    if (!description.trim()) {
      toast(t('features.borrowed.descriptionRequired'), 'alert')
      return
    }
    try {
      await incident.mutateAsync({
        itemId: item.id,
        condition,
        quantity: Number(qty),
        description: description.trim(),
      })
      toast(t('features.borrowed.incidentRecorded'))
      onClose()
    } catch {
      toast(t('common.error'), 'alert')
    }
  }

  return (
    <Dialog
      closeOnBackdrop={false}
      open
      onClose={onClose}
      title={t('features.borrowed.incidentTitle')}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button onClick={submit} disabled={incident.isPending}>
            {t('common.save')}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <div>
          <Label htmlFor="incident-condition">{t('features.borrowed.condition')}</Label>
          <select
            id="incident-condition"
            className={SELECT_CLS}
            value={condition}
            onChange={(e) => setCondition(e.target.value as ReturnCondition)}
          >
            <option value="DAMAGED">{t('features.borrowed.condition.DAMAGED')}</option>
            <option value="LOST">{t('features.borrowed.condition.LOST')}</option>
          </select>
        </div>
        <div>
          <Label htmlFor="incident-qty">{t('features.borrowed.incidentQty')}</Label>
          <Input id="incident-qty" type="number" min={1} value={qty} onChange={(e) => setQty(e.target.value)} />
        </div>
        <div>
          <Label htmlFor="incident-desc">{t('features.borrowed.description')}</Label>
          <Input id="incident-desc" value={description} onChange={(e) => setDescription(e.target.value)} />
        </div>
      </div>
    </Dialog>
  )
}

function AssignDialog({ item, onClose }: { item: BorrowedItem; onClose: () => void }) {
  const { t } = useTranslation()
  const toast = useToast()
  const assign = useAssignBorrowedItem()
  const { data: areas = [] } = useScopedAreas()
  const [areaId, setAreaId] = useState(item.workAreaId ?? '')

  const submit = async () => {
    try {
      await assign.mutateAsync({ itemId: item.id, version: item.version, workAreaId: areaId })
      toast(t('features.borrowed.assigned'))
      onClose()
    } catch (error) {
      toast(error instanceof ApiError ? error.message : t('common.error'), 'alert')
    }
  }

  return (
    <Dialog
      closeOnBackdrop={false}
      open
      onClose={onClose}
      title={t('features.borrowed.assignTitle')}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button disabled={!areaId || assign.isPending} onClick={() => void submit()}>
            {t('common.save')}
          </Button>
        </>
      }
    >
      <div className="space-y-2">
        <p className="text-sm text-muted-foreground">{item.itemName}</p>
        <Label htmlFor="borrowed-assign-area">{t('features.borrowed.assignArea')}</Label>
        <select
          id="borrowed-assign-area"
          className={SELECT_CLS}
          value={areaId}
          onChange={(e) => setAreaId(e.target.value)}
        >
          <option value="">{t('common.selectPlaceholder')}</option>
          {areas.map((area) => (
            <option key={area.id} value={area.id}>
              {area.name}
            </option>
          ))}
        </select>
      </div>
    </Dialog>
  )
}

export default function BorrowedListPage() {
  const { t } = useTranslation()
  const toast = useToast()
  const { data: offers = [], isPending: offersPending } = useLoanOffers('OFFERED')
  const { data: items = [], isPending: itemsPending } = useBorrowedItems()
  const { data: overdue = [] } = useOverdueBorrowedItems()
  const issue = useIssueBorrowedItem()
  const reject = useRejectLoanOffer()

  const [accepting, setAccepting] = useState<BorrowedItem | null>(null)
  const [rejecting, setRejecting] = useState<BorrowedItem | null>(null)
  const [returning, setReturning] = useState<BorrowedItem | null>(null)
  const [incident, setIncident] = useState<BorrowedItem | null>(null)
  const [assigning, setAssigning] = useState<BorrowedItem | null>(null)
  const [detailItem, setDetailItem] = useState<BorrowedItem | null>(null)

  const borrowable = useMemo(() => items.filter((item) => item.status !== 'OFFERED'), [items])

  return (
    <div>
      <PageHeader title={t('features.borrowed.title')} sub={t('features.borrowed.sub')} />

      <div className="flex w-full flex-col items-start gap-[16px] xl:flex-row">
        <div className="flex w-full min-w-0 flex-1 flex-col gap-[16px]">
          <section id="mo-borrowed-offers" className="w-full overflow-hidden rounded-[16px] border border-[#E3EAE0] bg-white shadow-[0px_1px_2px_#06281B0A]">
            <div className="flex w-full items-center justify-between gap-3 px-4 py-[14px]">
              <span className="text-[9.5px] font-semibold uppercase tracking-[1.1px] text-[#8C9F94]">
                {t('features.borrowed.offersTitle')}
              </span>
              <span className="flex w-fit items-center rounded-full bg-[#F7F4E7] px-[9px] py-1 text-[10px] font-bold text-[#9A6A0C]">
                {t('features.borrowed.offersCount', { defaultValue: '{{count}} chào', count: offers.length })}
              </span>
            </div>
            <div className="h-px w-full bg-[#ECF1E9]" />
            <div className="flex w-full items-center gap-3 bg-[#F7F9F5] px-4 py-[10px]">
              <span className="min-w-0 flex-1 whitespace-nowrap font-mono text-[9px] font-semibold uppercase tracking-[1px] text-[#8C9F94]">
                {t('features.borrowed.name')}
              </span>
              <span className="min-w-0 flex-1 whitespace-nowrap font-mono text-[9px] font-semibold uppercase tracking-[1px] text-[#8C9F94]">
                {t('features.borrowed.owner')}
              </span>
              <span className="w-[70px] shrink-0 whitespace-nowrap text-right font-mono text-[9px] font-semibold uppercase tracking-[1px] text-[#8C9F94]">
                {t('features.allocations.qty')}
              </span>
              <span className="w-[110px] shrink-0 whitespace-nowrap font-mono text-[9px] font-semibold uppercase tracking-[1px] text-[#8C9F94]">
                {t('features.borrowed.expectedReturn')}
              </span>
              <span className="w-[120px] shrink-0 whitespace-nowrap text-right font-mono text-[9px] font-semibold uppercase tracking-[1px] text-[#8C9F94]">
                {t('common.actions')}
              </span>
            </div>

            {offersPending ? (
              <p className="py-8 text-center font-mono text-xs text-[#8AA298]">{t('common.loading')}</p>
            ) : offers.length === 0 ? (
              <div className="flex flex-col items-center gap-[9px] px-4 py-10 text-center">
                <PackageOpen className="size-6 text-[#C2D0C4]" aria-hidden />
                <span className="text-[12px] font-semibold text-[#7C9287]">{t('features.borrowed.noOffers')}</span>
                <span className="w-[340px] max-w-full text-[10px] leading-[15px] text-[#A3B4A9]">
                  {t('features.borrowed.noOffersHint', {
                    defaultValue: 'Chào cho mượn từ giáo dân sẽ xuất hiện tại đây để bạn duyệt.',
                  })}
                </span>
              </div>
            ) : (
              <ul className="flex w-full flex-col">
                {offers.map((o) => (
                  <li
                    key={o.id}
                    {...rowActivation(o, setDetailItem)}
                    className={`flex w-full items-center gap-3 border-b border-[#F0F4EC] px-4 py-[11px] last:border-0 ${CLICKABLE_ROW}`}
                  >
                    <span className="min-w-0 flex-1 truncate text-[11.5px] font-bold text-[#0B2E1F]">{o.itemName}</span>
                    <span className="min-w-0 flex-1 truncate text-[11px] text-[#5C7468]">{o.ownerName}</span>
                    <span className="w-[70px] shrink-0 text-right font-mono text-[11px] text-[#233A2E]">{o.quantity}</span>
                    <span className="w-[110px] shrink-0 font-mono text-[10px] text-[#5C7468]">{viDate(o.expectedReturnDate)}</span>
                    <span className="flex w-[120px] shrink-0 items-center justify-end gap-[5px]">
                      <button
                        type="button"
                        onClick={() => setAccepting(o)}
                        aria-label={t('features.borrowed.accept')}
                        title={t('features.borrowed.accept')}
                        className="grid size-6 place-items-center rounded-[7px] bg-[#0A5C36] text-white transition-colors hover:bg-[#0D7344]"
                      >
                        <CheckCircle2 className="size-[11px]" aria-hidden />
                      </button>
                      <button
                        type="button"
                        onClick={() => setRejecting(o)}
                        aria-label={t('features.borrowed.reject')}
                        title={t('features.borrowed.reject')}
                        className="grid size-6 place-items-center rounded-[7px] border border-[#EFCFC7] bg-[#FBEDEA] text-[#A33F37] transition-colors hover:bg-[#F7DDD8]"
                      >
                        <X className="size-[11px]" aria-hidden />
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="w-full overflow-hidden rounded-[16px] border border-[#E3EAE0] bg-white shadow-[0px_1px_2px_#06281B0A]">
            <div className="flex w-full items-center justify-between gap-3 px-4 py-[14px]">
              <span className="text-[9.5px] font-semibold uppercase tracking-[1.1px] text-[#8C9F94]">
                {t('features.borrowed.itemsTitle')}
              </span>
              <span className="flex w-fit items-center rounded-full bg-[#F1F6EE] px-[9px] py-1 text-[10px] font-bold text-[#4F7A61]">
                {t('features.borrowed.itemsCount', { defaultValue: '{{count}} món', count: borrowable.length })}
              </span>
            </div>
            <div className="h-px w-full bg-[#ECF1E9]" />
            <div className="flex w-full items-center gap-3 bg-[#F7F9F5] px-4 py-[10px]">
              <span className="min-w-0 flex-1 whitespace-nowrap font-mono text-[9px] font-semibold uppercase tracking-[1px] text-[#8C9F94]">
                {t('features.borrowed.name')}
              </span>
              <span className="min-w-0 flex-1 whitespace-nowrap font-mono text-[9px] font-semibold uppercase tracking-[1px] text-[#8C9F94]">
                {t('features.borrowed.owner')}
              </span>
              <span className="w-[70px] shrink-0 whitespace-nowrap text-right font-mono text-[9px] font-semibold uppercase tracking-[1px] text-[#8C9F94]">
                {t('features.allocations.qty')}
              </span>
              <span className="w-[110px] shrink-0 whitespace-nowrap font-mono text-[9px] font-semibold uppercase tracking-[1px] text-[#8C9F94]">
                {t('common.status')}
              </span>
              <span className="w-[110px] shrink-0 whitespace-nowrap font-mono text-[9px] font-semibold uppercase tracking-[1px] text-[#8C9F94]">
                {t('features.borrowed.expectedReturn')}
              </span>
              <span className="w-[120px] shrink-0 whitespace-nowrap text-right font-mono text-[9px] font-semibold uppercase tracking-[1px] text-[#8C9F94]">
                {t('common.actions')}
              </span>
            </div>

            {itemsPending ? (
              <p className="py-8 text-center font-mono text-xs text-[#8AA298]">{t('common.loading')}</p>
            ) : borrowable.length === 0 ? (
              <div className="flex flex-col items-center gap-[9px] px-4 py-10 text-center">
                <PackageOpen className="size-6 text-[#C2D0C4]" aria-hidden />
                <span className="text-[12px] font-semibold text-[#7C9287]">{t('features.borrowed.empty')}</span>
                <span className="w-[340px] max-w-full text-[10px] leading-[15px] text-[#A3B4A9]">
                  {t('features.borrowed.emptyHint', {
                    defaultValue: 'Đồ mượn đã duyệt và lịch hẹn trả sẽ được theo dõi tại đây.',
                  })}
                </span>
              </div>
            ) : (
              <ul className="flex w-full flex-col">
                {borrowable.map((i) => (
                  <li
                    key={i.id}
                    {...rowActivation(i, setDetailItem)}
                    className={`flex w-full items-center gap-3 border-b border-[#F0F4EC] px-4 py-[11px] last:border-0 ${CLICKABLE_ROW}`}
                  >
                    <span className="min-w-0 flex-1 truncate text-[11.5px] font-bold text-[#0B2E1F]">{i.itemName}</span>
                    <span className="min-w-0 flex-1 truncate text-[11px] text-[#5C7468]">{i.ownerName}</span>
                    <span className="w-[70px] shrink-0 text-right font-mono text-[11px] text-[#233A2E]">{i.quantity}</span>
                    <span className="w-[110px] shrink-0">
                      <span className="inline-flex items-center rounded-full border border-[#E4EAE0] bg-[#F3F6F1] px-2 py-[3px] text-[9.5px] font-semibold text-[#6B8175]">
                        {t(`status.${i.status}`, { defaultValue: i.status })}
                      </span>
                    </span>
                    <span
                      className={`w-[110px] shrink-0 font-mono text-[10px] ${
                        i.overdue ? 'font-bold text-[#A33F37]' : 'text-[#5C7468]'
                      }`}
                    >
                      {viDate(i.expectedReturnDate)}
                    </span>
                    <span className="flex w-[120px] shrink-0 items-center justify-end gap-[5px]">
                      {i.status === 'ACCEPTED' && (
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await issue.mutateAsync({ itemId: i.id })
                              toast(t('features.borrowed.issued'))
                            } catch {
                              toast(t('common.error'), 'alert')
                            }
                          }}
                          className="flex h-6 items-center rounded-[7px] bg-[#0A5C36] px-2 text-[9.5px] font-bold text-white transition-colors hover:bg-[#0D7344]"
                        >
                          {t('features.borrowed.issue')}
                        </button>
                      )}
                      {(i.status === 'ISSUED' || i.status === 'IN_USE') && (
                        <>
                          <button
                            type="button"
                            onClick={() => setReturning(i)}
                            aria-label={t('features.borrowed.return')}
                            title={t('features.borrowed.return')}
                            className="grid size-6 place-items-center rounded-[7px] border border-[#E7EEE3] bg-white text-[#0A5C36] transition-colors hover:bg-[#EDF4EA]"
                          >
                            <RotateCcw className="size-[11px]" aria-hidden />
                          </button>
                          <button
                            type="button"
                            onClick={() => setIncident(i)}
                            aria-label={t('features.borrowed.incident')}
                            title={t('features.borrowed.incident')}
                            className="grid size-6 place-items-center rounded-[7px] border border-[#EFCFC7] bg-[#FBEDEA] text-[#A33F37] transition-colors hover:bg-[#F7DDD8]"
                          >
                            <ShieldAlert className="size-[11px]" aria-hidden />
                          </button>
                        </>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <aside className="flex w-full shrink-0 flex-col gap-[14px] xl:w-[300px]">
          <section className="w-full overflow-hidden rounded-[16px] border border-[#E3EAE0] bg-white shadow-[0px_1px_2px_#06281B0A]">
            <div className="flex w-full items-center justify-between gap-3 px-4 py-[14px]">
              <span className="font-mono text-[9px] font-semibold uppercase tracking-[1.1px] text-[#8C9F94]">
                {t('features.borrowed.overdueTitle')}
              </span>
              <span className="flex w-fit items-center rounded-full bg-[#FBEDEA] px-[9px] py-1 text-[10px] font-bold text-[#A33F37]">
                {t('features.borrowed.overdueCount', { defaultValue: '{{count}} món', count: overdue.length })}
              </span>
            </div>
            <div className="h-px w-full bg-[#ECF1E9]" />
            {overdue.length === 0 ? (
              <p className="px-4 py-6 text-center text-[10.5px] text-[#A3B4A9]">{t('features.borrowed.noOverdue')}</p>
            ) : (
              <ul className="flex w-full flex-col px-4 pb-3 pt-1">
                {overdue.map((o) => (
                  <li key={o.id} className="flex w-full items-center justify-between gap-2 border-b border-[#F0F4EC] py-[9px] last:border-0">
                    <span className="min-w-0">
                      <span className="block truncate text-[11px] font-bold text-[#0B2E1F]">{o.itemName}</span>
                      <span className="block truncate font-mono text-[9px] text-[#A3B4A9]">{o.ownerName}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setAssigning(o)}
                      className="shrink-0 text-[10px] font-bold text-[#0A5C36] hover:underline"
                    >
                      {t('features.borrowed.assign')}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </aside>
      </div>

      {accepting && <AcceptDialog offer={accepting} onClose={() => setAccepting(null)} />}
      {assigning && <AssignDialog item={assigning} onClose={() => setAssigning(null)} />}
      {returning && <ReturnDialog item={returning} onClose={() => setReturning(null)} />}
      {incident && <IncidentDialog item={incident} onClose={() => setIncident(null)} />}
      {rejecting && (
        <ReasonDialog
          title={t('features.borrowed.rejectTitle')}
          onClose={() => setRejecting(null)}
          onSubmit={async (reason) => {
            try {
              await reject.mutateAsync({ offerId: rejecting.id, version: rejecting.version, reason })
              toast(t('features.borrowed.rejected'))
            } catch {
              toast(t('common.error'), 'alert')
            }
          }}
        />
      )}

      <DetailDialog
        open={detailItem !== null}
        onClose={() => setDetailItem(null)}
        title={t('features.borrowed.detailTitle')}
        subtitle={detailItem?.itemName}
        fields={
          detailItem
            ? [
                { label: t('features.borrowed.name'), value: detailItem.itemName },
                { label: t('features.borrowed.owner'), value: detailItem.ownerName },
                { label: t('features.borrowed.contact'), value: detailItem.ownerPhone || '—' },
                { label: t('features.borrowed.ownerAddressLabel'), value: detailItem.ownerAddress || '—' },
                { label: t('features.allocations.qty'), value: detailItem.quantity },
                { label: t('features.borrowed.expectedReturn'), value: viDate(detailItem.expectedReturnDate) },
                {
                  label: t('common.status'),
                  value: t(`status.${detailItem.status}`, { defaultValue: detailItem.status }),
                },
                { label: t('features.borrowed.initialConditionLabel'), value: detailItem.initialCondition || '—' },
                { label: t('features.borrowed.descriptionLabel'), value: detailItem.description || '—' },
                { label: t('features.borrowed.ownerNoteLabel'), value: detailItem.ownerNote || '—' },
                { label: t('features.borrowed.rejectionReasonLabel'), value: detailItem.rejectionReason || '—' },
                { label: t('features.borrowed.createdAtLabel'), value: viDate(detailItem.createdAt) },
              ]
            : []
        }
      >
        {detailItem ? (
          <div className="space-y-2">
            <p className="font-mono text-[9.5px] font-semibold uppercase tracking-[1px] text-[#8C9F94]">
              {t('features.borrowed.transactionsTitle')}
            </p>
            {detailItem.transactions.length === 0 ? (
              <p className="text-xs text-muted-foreground">{t('features.borrowed.transactionsEmpty')}</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-border text-xs uppercase text-muted-foreground">
                    <tr>
                      <th className="px-2 py-2">{t('features.borrowed.transactionDate')}</th>
                      <th className="px-2 py-2">{t('features.borrowed.transactionKind')}</th>
                      <th className="px-2 py-2 text-right">{t('features.allocations.qty')}</th>
                      <th className="px-2 py-2">{t('features.borrowed.condition')}</th>
                      <th className="px-2 py-2">{t('features.borrowed.reason')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {detailItem.transactions.map((transaction) => (
                      <tr key={transaction.id}>
                        <td className="px-2 py-2 text-xs text-muted-foreground">{viDate(transaction.borrowDate)}</td>
                        <td className="px-2 py-2">
                          {t(`features.borrowed.transactionKind.${transaction.kind}`, {
                            defaultValue: transaction.kind,
                          })}
                        </td>
                        <td className="px-2 py-2 text-right font-mono tabular">{transaction.quantity ?? '—'}</td>
                        <td className="px-2 py-2">
                          {transaction.condition
                            ? t(`features.borrowed.condition.${transaction.condition}`, {
                                defaultValue: transaction.condition,
                              })
                            : '—'}
                        </td>
                        <td className="px-2 py-2 text-xs text-muted-foreground">{transaction.note || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : null}
      </DetailDialog>
    </div>
  )
}