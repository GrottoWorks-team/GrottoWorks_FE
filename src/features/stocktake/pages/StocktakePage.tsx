// Kiểm kê vật tư cuối mùa (F-RES-22) — /community/stocktake (ban hành giáo) và
// /material-officer/stocktake (MO). Một phiên chụp tồn hệ thống, MO/ban hành giáo
// đếm thực tế, ban hành giáo duyệt (người duyệt phải khác người đếm) thì mới ghi
// điều chỉnh thừa/thiếu vào sổ kho.
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AlertCircle, ClipboardCheck, Plus } from 'lucide-react'
import { PageHeader } from '@/components/shared/PageHeader'
import { EmptyState } from '@/components/shared/EmptyState'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { useToast } from '@/components/ui/toast'
import { useAuth } from '@/lib/auth'
import { formatQuantity, viDateTime } from '@/lib/format'
import { useSeasons } from '@/features/season/api'
import { useMaterials } from '@/features/materials/api'
import { useSeasonContext } from '@/features/season/season-context'
import { useAreas } from '@/features/areas/api'
import {
  useAddStocktakeItem,
  useApproveStocktake,
  useOpenStocktake,
  useRejectStocktake,
  useStocktakes,
  useSubmitStocktake,
  useUpdateStocktakeCounts,
  type StocktakeDto,
  type StocktakeStatus,
} from '../api'

const SELECT_CLS =
  'flex h-9 rounded-md border border-border bg-card px-2.5 py-1 text-xs text-foreground transition-colors focus-visible:outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30'

const NUMBER_CLS =
  'mt-1 flex h-9 w-full rounded-md border border-border bg-card px-2 py-1 text-sm text-foreground transition-colors focus-visible:outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30'

const STATUS_STYLE: Record<StocktakeStatus, string> = {
  DRAFT: 'border-border bg-muted text-muted-foreground',
  SUBMITTED: 'border-amber-300 bg-amber-50 text-amber-700',
  APPROVED: 'border-emerald-300 bg-emerald-50 text-emerald-700',
  REJECTED: 'border-destructive/30 bg-destructive/10 text-destructive',
}

function StatusBadge({ status }: { status: StocktakeStatus }) {
  const { t } = useTranslation()
  return (
    <span className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold ${STATUS_STYLE[status]}`}>
      {t(`features.stocktake.status.${status}`)}
    </span>
  )
}

function OpenDialog({
  seasonId,
  isParish,
  onClose,
}: {
  seasonId: string
  isParish: boolean
  onClose: () => void
}) {
  const { t } = useTranslation()
  const toast = useToast()
  const { user } = useAuth()
  const open = useOpenStocktake()
  const { data: areas = [] } = useAreas([seasonId])
  const myAreas = useMemo(
    () => (isParish ? areas : areas.filter((area) => !area.officerId || area.officerId === user?.id)),
    [areas, isParish, user?.id],
  )

  const [workAreaId, setWorkAreaId] = useState('')
  const [note, setNote] = useState('')

  const submit = async () => {
    try {
      await open.mutateAsync({
        seasonId,
        workAreaId: workAreaId || null,
        note: note.trim() || null,
      })
      toast(t('features.stocktake.opened'))
      onClose()
    } catch (error) {
      toast(error instanceof Error ? error.message : t('common.error'), 'alert')
    }
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title={t('features.stocktake.openTitle')}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button onClick={() => void submit()} disabled={open.isPending}>
            {t('common.save')}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-xs text-muted-foreground">{t('features.stocktake.openHint')}</p>
        <div>
          <Label htmlFor="stocktake-location">{t('features.stocktake.location')}</Label>
          <select
            id="stocktake-location"
            className={SELECT_CLS}
            value={workAreaId}
            onChange={(event) => setWorkAreaId(event.target.value)}
          >
            {isParish && <option value="">{t('features.stocktake.parishWarehouse')}</option>}
            {myAreas.map((area) => (
              <option key={area.id} value={area.id}>
                {area.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <Label htmlFor="stocktake-note">{t('features.stocktake.note')}</Label>
          <Textarea
            id="stocktake-note"
            rows={3}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder={t('features.stocktake.notePlaceholder')}
          />
        </div>
      </div>
    </Dialog>
  )
}

interface CountState {
  usable: string
  damaged: string
  lost: string
  reason: string
}

function CountDialog({
  stocktake,
  readOnly,
  onClose,
}: {
  stocktake: StocktakeDto
  readOnly: boolean
  onClose: () => void
}) {
  const { t } = useTranslation()
  const toast = useToast()
  const update = useUpdateStocktakeCounts()
  const submit = useSubmitStocktake()
  const [lines, setLines] = useState<Record<string, CountState>>(() =>
    Object.fromEntries(
      stocktake.items.map((item) => [
        item.id,
        {
          usable: item.countedUsable === null ? '' : String(item.countedUsable),
          damaged: String(item.countedDamaged ?? 0),
          lost: String(item.countedLost ?? 0),
          reason: item.varianceReason ?? '',
        },
      ]),
    ),
  )

  const patch = (itemId: string, values: Partial<CountState>) =>
    setLines((current) => ({ ...current, [itemId]: { ...current[itemId], ...values } }))

  const save = async (andSubmit: boolean) => {
    try {
      const saved = await update.mutateAsync({
        stocktakeId: stocktake.id,
        version: stocktake.version,
        items: stocktake.items.map((item) => ({
          itemId: item.id,
          countedUsable: lines[item.id]?.usable === '' ? null : Number(lines[item.id]?.usable),
          countedDamaged: Number(lines[item.id]?.damaged || 0),
          countedLost: Number(lines[item.id]?.lost || 0),
          varianceReason: lines[item.id]?.reason.trim() || null,
        })),
      })
      if (andSubmit) {
        await submit.mutateAsync({ stocktakeId: saved.id, version: saved.version })
        toast(t('features.stocktake.submitted'))
      } else {
        toast(t('features.stocktake.saved'))
      }
      onClose()
    } catch (error) {
      toast(error instanceof Error ? error.message : t('common.error'), 'alert')
    }
  }

  return (
    <Dialog
      open
      onClose={onClose}
      size="lg"
      title={`${t('features.stocktake.countTitle')} — ${
        stocktake.workAreaName ?? t('features.stocktake.parishWarehouse')
      }`}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            {readOnly ? t('common.close') : t('common.cancel')}
          </Button>
          {!readOnly && (
            <>
              <Button variant="outline" onClick={() => void save(false)} disabled={update.isPending}>
                {t('features.stocktake.saveCounts')}
              </Button>
              <Button onClick={() => void save(true)} disabled={update.isPending || submit.isPending}>
                {t('features.stocktake.submit')}
              </Button>
            </>
          )}
        </>
      }
    >
      <div className="space-y-3">
        <p className="text-xs text-muted-foreground">{t('features.stocktake.countHint')}</p>
        {stocktake.rejectionReason && (
          <p className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive">
            {t('features.stocktake.rejectedReason', { reason: stocktake.rejectionReason })}
          </p>
        )}
        <div className="overflow-x-auto rounded-md border border-border">
          <table className="w-full text-left text-xs">
            <thead className="bg-muted/40 font-semibold uppercase text-muted-foreground">
              <tr>
                <th className="px-3 py-2">{t('features.stocktake.material')}</th>
                <th className="px-3 py-2 text-right">{t('features.stocktake.systemQuantity')}</th>
                <th className="px-3 py-2">{t('features.stocktake.countedUsable')}</th>
                <th className="px-3 py-2">{t('features.stocktake.countedDamaged')}</th>
                <th className="px-3 py-2">{t('features.stocktake.countedLost')}</th>
                <th className="px-3 py-2 text-right">{t('features.stocktake.variance')}</th>
                <th className="px-3 py-2">{t('features.stocktake.varianceReason')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {stocktake.items.map((item) => {
                const counted = lines[item.id]?.usable
                const variance =
                  counted === undefined || counted === '' ? 0 : Number(counted) - item.systemQuantity
                return (
                  <tr key={item.id}>
                    <td className="px-3 py-2">
                      <p className="font-medium text-foreground">{item.materialName}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {item.materialCode} · {item.unit}
                      </p>
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatQuantity(item.systemQuantity)}</td>
                    <td className="px-3 py-2">
                      <Input
                        aria-label={t('features.stocktake.countedUsable')}
                        className={NUMBER_CLS}
                        type="number"
                        min="0"
                        step="0.01"
                        value={lines[item.id]?.usable ?? ''}
                        disabled={readOnly}
                        onChange={(event) => patch(item.id, { usable: event.target.value })}
                      />
                    </td>
                    <td className="px-3 py-2">
                      <Input
                        aria-label={t('features.stocktake.countedDamaged')}
                        className={NUMBER_CLS}
                        type="number"
                        min="0"
                        step="0.01"
                        value={lines[item.id]?.damaged ?? '0'}
                        disabled={readOnly}
                        onChange={(event) => patch(item.id, { damaged: event.target.value })}
                      />
                    </td>
                    <td className="px-3 py-2">
                      <Input
                        aria-label={t('features.stocktake.countedLost')}
                        className={NUMBER_CLS}
                        type="number"
                        min="0"
                        step="0.01"
                        value={lines[item.id]?.lost ?? '0'}
                        disabled={readOnly}
                        onChange={(event) => patch(item.id, { lost: event.target.value })}
                      />
                    </td>
                    <td
                      className={`px-3 py-2 text-right font-semibold tabular-nums ${
                        variance === 0 ? 'text-muted-foreground' : variance > 0 ? 'text-emerald-600' : 'text-destructive'
                      }`}
                    >
                      {variance > 0 ? '+' : ''}
                      {formatQuantity(variance)}
                    </td>
                    <td className="px-3 py-2">
                      <Input
                        aria-label={t('features.stocktake.varianceReason')}
                        className={NUMBER_CLS}
                        value={lines[item.id]?.reason ?? ''}
                        disabled={readOnly}
                        onChange={(event) => patch(item.id, { reason: event.target.value })}
                        placeholder={t('features.stocktake.reasonPlaceholder')}
                      />
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>
    </Dialog>
  )
}

function RejectDialog({ stocktake, onClose }: { stocktake: StocktakeDto; onClose: () => void }) {
  const { t } = useTranslation()
  const toast = useToast()
  const reject = useRejectStocktake()
  const [reason, setReason] = useState('')

  const submit = async () => {
    try {
      await reject.mutateAsync({ stocktakeId: stocktake.id, version: stocktake.version, reason: reason.trim() })
      toast(t('features.stocktake.rejected'))
      onClose()
    } catch (error) {
      toast(error instanceof Error ? error.message : t('common.error'), 'alert')
    }
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title={t('features.stocktake.rejectTitle')}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button onClick={() => void submit()} disabled={reject.isPending || !reason.trim()}>
            {t('common.save')}
          </Button>
        </>
      }
    >
      <div>
        <Label htmlFor="stocktake-reject-reason">{t('features.stocktake.reason')}</Label>
        <Textarea
          id="stocktake-reject-reason"
          rows={3}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
        />
      </div>
    </Dialog>
  )
}

function AddItemDialog({ stocktake, onClose }: { stocktake: StocktakeDto; onClose: () => void }) {
  const { t } = useTranslation()
  const toast = useToast()
  const addItem = useAddStocktakeItem()
  const { data: materials = [] } = useMaterials()
  const [materialId, setMaterialId] = useState('')

  const candidates = materials.filter(
    (material) => !stocktake.items.some((item) => item.materialId === material.id),
  )

  const submit = async () => {
    try {
      await addItem.mutateAsync({
        stocktakeId: stocktake.id,
        version: stocktake.version,
        materialId,
      })
      toast(t('features.stocktake.addItemDone'))
      onClose()
    } catch (error) {
      toast(error instanceof Error ? error.message : t('common.error'), 'alert')
    }
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title={t('features.stocktake.addItemTitle')}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button onClick={() => void submit()} disabled={!materialId || addItem.isPending}>
            {t('features.stocktake.addItem')}
          </Button>
        </>
      }
    >
      <div className="space-y-2">
        <p className="text-xs text-muted-foreground">{t('features.stocktake.addItemHint')}</p>
        <Label htmlFor="stocktake-add-item">{t('features.stocktake.material')}</Label>
        <select
          id="stocktake-add-item"
          className={SELECT_CLS + ' w-full'}
          value={materialId}
          onChange={(event) => setMaterialId(event.target.value)}
        >
          <option value="">{t('common.selectPlaceholder')}</option>
          {candidates.map((material) => (
            <option key={material.id} value={material.id}>
              {material.name} ({material.unit})
            </option>
          ))}
        </select>
      </div>
    </Dialog>
  )
}

function ApproveDialog({ stocktake, onClose }: { stocktake: StocktakeDto; onClose: () => void }) {
  const { t } = useTranslation()
  const toast = useToast()
  const approve = useApproveStocktake()
  const [reason, setReason] = useState('')
  const tooShort = reason.trim().length < 10

  const submit = async () => {
    try {
      await approve.mutateAsync({
        stocktakeId: stocktake.id,
        version: stocktake.version,
        selfApprovalReason: reason.trim(),
      })
      toast(t('features.stocktake.approved'))
      onClose()
    } catch (error) {
      toast(error instanceof Error ? error.message : t('common.error'), 'alert')
    }
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title={t('features.stocktake.selfApprovalTitle')}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button onClick={() => void submit()} disabled={approve.isPending || tooShort}>
            {t('features.stocktake.approve')}
          </Button>
        </>
      }
    >
      <div className="space-y-2">
        <p className="text-sm text-muted-foreground">{t('features.stocktake.selfApprovalHint')}</p>
        <Label htmlFor="stocktake-self-approval-reason">{t('features.stocktake.reason')}</Label>
        <Textarea
          id="stocktake-self-approval-reason"
          rows={3}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
        />
        {tooShort && <p className="text-xs text-destructive">{t('features.stocktake.selfApprovalTooShort')}</p>}
      </div>
    </Dialog>
  )
}

export default function StocktakePage() {
  const { t } = useTranslation()
  const toast = useToast()
  const { user } = useAuth()
  const { seasonId: headerSeasonId } = useSeasonContext()
  const { data: seasons = [] } = useSeasons()

  const [seasonId, setSeasonId] = useState(headerSeasonId ?? '')
  const [status, setStatus] = useState<StocktakeStatus | ''>('')
  const [page, setPage] = useState(1)
  const pageSize = 15
  const [openOpen, setOpenOpen] = useState(false)
  const [counting, setCounting] = useState<StocktakeDto | null>(null)
  const [rejecting, setRejecting] = useState<StocktakeDto | null>(null)
  const [approving, setApproving] = useState<StocktakeDto | null>(null)
  const [addingItem, setAddingItem] = useState<StocktakeDto | null>(null)

  useEffect(() => {
    if (headerSeasonId) setSeasonId((current) => current || headerSeasonId)
  }, [headerSeasonId])

  useEffect(() => {
    if (seasonId) return
    const fallback = seasons.find((season) => season.status === 'ACTIVE') ?? seasons[0]
    if (fallback) setSeasonId(fallback.id)
  }, [seasonId, seasons])

  const { data, isPending, isError, refetch } = useStocktakes(
    { seasonId: seasonId || undefined, status: status || undefined, page, size: pageSize },
    { enabled: Boolean(seasonId) },
  )
  const approve = useApproveStocktake()

  const rows = data?.data ?? []
  const info = data?.page ?? { page: 1, size: pageSize, totalItems: 0, totalPages: 1 }
  const isParish = user?.role === 'COMMUNITY'
  const isOfficer = user?.role === 'MATERIAL_OFFICER'
  const canCount = isParish || isOfficer

  const onApprove = async (stocktake: StocktakeDto) => {
    // P1-1: whoever counted the stock must justify approving it themselves.
    if (stocktake.countedBy === user?.id) {
      setApproving(stocktake)
      return
    }

    try {
      await approve.mutateAsync({ stocktakeId: stocktake.id, version: stocktake.version })
      toast(t('features.stocktake.approved'))
    } catch (error) {
      toast(error instanceof Error ? error.message : t('common.error'), 'alert')
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('features.stocktake.title')}
        sub={t('features.stocktake.sub')}
        actions={
          canCount && seasonId ? (
            <Button onClick={() => setOpenOpen(true)} className="flex items-center gap-2">
              <Plus className="size-4" />
              {t('features.stocktake.open')}
            </Button>
          ) : undefined
        }
      />

      <div className="flex items-start gap-2 rounded-card border border-border bg-muted/40 px-4 py-3 text-xs text-muted-foreground">
        <ClipboardCheck className="mt-0.5 size-4 shrink-0" />
        <p>{t('features.stocktake.disclaimer')}</p>
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-card border border-border bg-card p-3">
        <select
          className={SELECT_CLS}
          value={seasonId}
          onChange={(event) => {
            setSeasonId(event.target.value)
            setPage(1)
          }}
        >
          <option value="">{t('features.stocktake.chooseSeason')}</option>
          {seasons.map((season) => (
            <option key={season.id} value={season.id}>
              {season.name} ({season.year})
            </option>
          ))}
        </select>
        <select
          className={SELECT_CLS}
          value={status}
          onChange={(event) => {
            setStatus(event.target.value as StocktakeStatus | '')
            setPage(1)
          }}
        >
          <option value="">{t('features.stocktake.allStatuses')}</option>
          <option value="DRAFT">{t('features.stocktake.status.DRAFT')}</option>
          <option value="SUBMITTED">{t('features.stocktake.status.SUBMITTED')}</option>
          <option value="APPROVED">{t('features.stocktake.status.APPROVED')}</option>
          <option value="REJECTED">{t('features.stocktake.status.REJECTED')}</option>
        </select>
      </div>

      <div className="overflow-hidden rounded-card border border-border bg-card">
        {!seasonId ? (
          <EmptyState text={t('features.stocktake.chooseSeasonHint')} />
        ) : isPending ? (
          <div className="p-8 text-center text-sm text-muted-foreground">{t('common.loading')}</div>
        ) : isError ? (
          <div className="p-8 text-center text-sm text-destructive">
            <AlertCircle className="mx-auto mb-2 size-8 text-destructive/80" />
            <p>{t('features.stocktake.loadError')}</p>
            <Button variant="outline" size="sm" onClick={() => refetch()} className="mt-4">
              {t('common.retry')}
            </Button>
          </div>
        ) : rows.length === 0 ? (
          <EmptyState text={t('features.stocktake.empty')} />
        ) : (
          <>
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-muted/40 text-xs font-semibold uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">{t('features.stocktake.createdAt')}</th>
                  <th className="px-4 py-3">{t('features.stocktake.location')}</th>
                  <th className="px-4 py-3">{t('features.stocktake.progress')}</th>
                  <th className="px-4 py-3">{t('common.status')}</th>
                  <th className="px-4 py-3 text-center">{t('common.actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map((stocktake) => {
                  const remaining = stocktake.items.filter((item) => item.countedUsable === null).length
                  const variances = stocktake.items.filter((item) => item.variance !== 0).length
                  return (
                    <tr key={stocktake.id} className="transition-colors hover:bg-muted/30">
                      <td className="px-4 py-3 text-xs text-muted-foreground">{viDateTime(stocktake.createdAt)}</td>
                      <td className="px-4 py-3 font-medium text-foreground">
                        {stocktake.workAreaName ?? t('features.stocktake.parishWarehouse')}
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">
                        {t('features.stocktake.progressValue', {
                          total: stocktake.items.length,
                          remaining,
                          variances,
                        })}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={stocktake.status} />
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-center gap-1">
                          {stocktake.status === 'DRAFT' && canCount && (
                            <>
                              <Button
                                variant="outline"
                                size="sm"
                                className="h-8 text-xs"
                                onClick={() => setCounting(stocktake)}
                              >
                                {t('features.stocktake.count')}
                              </Button>
                              {/* P2-4: hàng có thực nhưng sổ = 0 vẫn phải kiểm kê được. */}
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-8 text-xs"
                                onClick={() => setAddingItem(stocktake)}
                              >
                                <Plus className="size-3.5" />
                                {t('features.stocktake.addItem')}
                              </Button>
                            </>
                          )}
                          {stocktake.status === 'SUBMITTED' && isParish && (
                            <>
                              <Button
                                variant="outline"
                                size="sm"
                                className="h-8 text-xs text-emerald-700"
                                onClick={() => void onApprove(stocktake)}
                                disabled={approve.isPending}
                              >
                                {t('features.stocktake.approve')}
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-8 text-xs text-destructive"
                                onClick={() => setRejecting(stocktake)}
                              >
                                {t('features.stocktake.reject')}
                              </Button>
                            </>
                          )}
                          {stocktake.status !== 'DRAFT' && stocktake.status !== 'SUBMITTED' && (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-8 text-xs"
                              onClick={() => setCounting(stocktake)}
                            >
                              {t('features.stocktake.view')}
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            <div className="flex items-center justify-between border-t border-border px-4 py-3 text-xs text-muted-foreground">
              <span>
                {t('features.stocktake.paginationInfo', {
                  from: (info.page - 1) * info.size + 1,
                  to: Math.min(info.page * info.size, info.totalItems),
                  total: info.totalItems,
                })}
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={info.page <= 1}
                  onClick={() => setPage((value) => Math.max(1, value - 1))}
                >
                  ‹
                </Button>
                <span className="px-2 font-medium text-foreground">
                  {info.page}/{info.totalPages}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={info.page >= info.totalPages}
                  onClick={() => setPage((value) => value + 1)}
                >
                  ›
                </Button>
              </div>
            </div>
          </>
        )}
      </div>

      {openOpen && seasonId && <OpenDialog seasonId={seasonId} isParish={isParish} onClose={() => setOpenOpen(false)} />}
      {counting && (
        <CountDialog
          stocktake={counting}
          readOnly={counting.status !== 'DRAFT'}
          onClose={() => setCounting(null)}
        />
      )}
      {rejecting && <RejectDialog stocktake={rejecting} onClose={() => setRejecting(null)} />}
      {approving && <ApproveDialog stocktake={approving} onClose={() => setApproving(null)} />}
      {addingItem && <AddItemDialog stocktake={addingItem} onClose={() => setAddingItem(null)} />}
    </div>
  )
}
