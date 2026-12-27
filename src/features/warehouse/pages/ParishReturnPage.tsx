import { useWarehouseScope } from '../scope'
// Thu hồi vật tư chưa dùng từ khu về kho tổng (F-RES-23) — /material-officer/returns và
// /community/warehouse/returns. MO gửi phiếu, ban hành giáo xác nhận số thực nhận (chỉ số dùng
// được vào kho tổng); huỷ trước khi nhận thì hàng quay lại khu.
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AlertCircle, PackageCheck, Plus, Undo2 } from 'lucide-react'
import { PageHeader } from '@/components/shared/PageHeader'
import { EmptyState } from '@/components/shared/EmptyState'
import { DetailDialog } from '@/components/shared/DetailDialog'
import { CLICKABLE_ROW, rowActivation } from '@/components/shared/rowActivation'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { useToast } from '@/components/ui/toast'
import { useAuth } from '@/lib/auth'
import { formatQuantity, viDateTime } from '@/lib/format'
import { useSeasons } from '@/features/season/api'
import { useSeasonContext } from '@/features/season/season-context'
import { useAreas } from '@/features/areas/api'
import { useStockBlockers } from '../blockersApi'
import { useInventory } from '@/features/materials/api'
import {
  useCancelParishReturn,
  useConfirmParishReturn,
  useCreateParishReturn,
  useParishReturns,
  type ParishReturnDto,
  type ParishReturnStatus,
} from '../returnsApi'

const SELECT_CLS =
  'flex h-9 rounded-md border border-border bg-card px-2.5 py-1 text-xs text-foreground transition-colors focus-visible:outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30'

const INPUT_CLS =
  'mt-1 flex h-9 w-full rounded-md border border-border bg-card px-2 py-1 text-sm text-foreground transition-colors focus-visible:outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30'

interface LineState {
  materialId: string
  quantity: string
}

function CreateDialog({ seasonId, isParish, onClose }: { seasonId: string; isParish: boolean; onClose: () => void }) {
  const { t } = useTranslation()
  const toast = useToast()
  const { user } = useAuth()
  const create = useCreateParishReturn()
  const { data: areas = [] } = useAreas([seasonId])
  const myAreas = useMemo(
    () => (isParish ? areas : areas.filter((area) => area.officerId === user?.id)),
    [areas, isParish, user?.id],
  )
  const [workAreaId, setWorkAreaId] = useState('')
  const [note, setNote] = useState('')
  const [lines, setLines] = useState<LineState[]>([{ materialId: '', quantity: '1' }])

  useEffect(() => {
    if (!workAreaId && myAreas.length === 1) setWorkAreaId(myAreas[0].id)
  }, [myAreas, workAreaId])

  const inventory = useInventory({ seasonId, workAreaId: workAreaId || undefined, size: 100 })
  // P2-5: vật tư còn bị phân bổ cho việc chưa nghiệm thu → không trả về kho tổng được.
  const { data: blockers = [] } = useStockBlockers(workAreaId || undefined)
  const stock = (inventory.data?.data ?? []).filter((row) => row.unallocated > 0)
  const stockById = useMemo(() => new Map(stock.map((row) => [row.materialId, row])), [stock])

  const updateLine = (index: number, patch: Partial<LineState>) =>
    setLines((current) => current.map((line, position) => (position === index ? { ...line, ...patch } : line)))

  const submit = async () => {
    try {
      await create.mutateAsync({
        seasonId,
        sourceWorkAreaId: workAreaId,
        note: note.trim() || null,
        items: lines
          .filter((line) => line.materialId)
          .map((line) => ({ materialId: line.materialId, quantity: Number(line.quantity) })),
      })
      toast(t('features.returns.created'))
      onClose()
    } catch (error) {
      toast(error instanceof Error ? error.message : t('common.error'), 'alert')
    }
  }

  return (
    <Dialog
      closeOnBackdrop={false}
      open
      onClose={onClose}
      size="lg"
      title={t('features.returns.createTitle')}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button onClick={() => void submit()} disabled={create.isPending || !workAreaId}>
            {t('common.save')}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-xs text-muted-foreground">{t('features.returns.createHint')}</p>
        <div>
          <Label htmlFor="return-area">{t('features.returns.sourceArea')}</Label>
          <select
            id="return-area"
            className={SELECT_CLS}
            value={workAreaId}
            onChange={(event) => {
              setWorkAreaId(event.target.value)
              setLines([{ materialId: '', quantity: '1' }])
            }}
          >
            <option value="">{t('features.returns.selectArea')}</option>
            {myAreas.map((area) => (
              <option key={area.id} value={area.id}>
                {area.name}
              </option>
            ))}
          </select>
        </div>

        {/* P2-5: nói rõ còn vướng gì thay vì chỉ báo lỗi 409 khi bấm trả. */}
        {workAreaId && blockers.length > 0 && (
          <div className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-800">
            <p className="font-semibold">{t('features.returns.blockersTitle')}</p>
            <ul className="mt-1 space-y-0.5">
              {blockers.slice(0, 5).map((blocker) => (
                <li key={blocker.materialId}>
                  {blocker.code} - {blocker.name}: {formatQuantity(blocker.allocated)} {blocker.unit}{' '}
                  {t('features.returns.blockerHeld', { n: blocker.tasks.length })}
                </li>
              ))}
            </ul>
            <p className="mt-1">{t('features.returns.blockersHint')}</p>
          </div>
        )}

        <div className="space-y-2">
          <Label>{t('features.returns.lines')}</Label>          {lines.map((line, index) => {
            const available = line.materialId ? stockById.get(line.materialId)?.unallocated ?? 0 : 0
            return (
              <div key={index} className="grid grid-cols-[1fr_110px_auto] items-end gap-2">
                <div>
                  <select
                    aria-label={t('features.returns.material')}
                    className={SELECT_CLS}
                    value={line.materialId}
                    onChange={(event) => updateLine(index, { materialId: event.target.value })}
                  >
                    <option value="">{t('features.returns.selectMaterial')}</option>
                    {stock.map((row) => (
                      <option key={row.materialId} value={row.materialId}>
                        {row.materialCode} - {row.materialName} ({formatQuantity(row.unallocated)} {row.unit})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <Input
                    aria-label={t('features.returns.quantity')}
                    className={INPUT_CLS}
                    type="number"
                    min="0.01"
                    max={available}
                    step="0.01"
                    value={line.quantity}
                    onChange={(event) => updateLine(index, { quantity: event.target.value })}
                  />
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-9 text-xs text-destructive"
                  onClick={() => setLines((current) => current.filter((_, position) => position !== index))}
                  disabled={lines.length === 1}
                >
                  {t('common.remove')}
                </Button>
              </div>
            )
          })}
          <Button
            variant="outline"
            size="sm"
            className="text-xs"
            onClick={() => setLines((current) => [...current, { materialId: '', quantity: '1' }])}
          >
            <Plus className="size-3.5" />
            {t('features.returns.addLine')}
          </Button>
        </div>

        <div>
          <Label htmlFor="return-note">{t('features.returns.note')}</Label>
          <Textarea id="return-note" rows={2} value={note} onChange={(event) => setNote(event.target.value)} />
        </div>
      </div>
    </Dialog>
  )
}

function ConfirmDialog({ parishReturn, onClose }: { parishReturn: ParishReturnDto; onClose: () => void }) {
  const { t } = useTranslation()
  const toast = useToast()
  const scope = useWarehouseScope()
  const confirm = useConfirmParishReturn()
  const [lines, setLines] = useState<Record<string, { usable: string; unusable: string }>>(() =>
    Object.fromEntries(
      parishReturn.items.map((item) => [item.id, { usable: String(item.returnedQuantity), unusable: '0' }]),
    ),
  )

  const submit = async () => {
    try {
      await confirm.mutateAsync({
        parishReturnId: parishReturn.id,
        version: parishReturn.version,
        items: parishReturn.items.map((item) => ({
          itemId: item.id,
          usableQuantity: Number(lines[item.id]?.usable ?? 0),
          unusableQuantity: Number(lines[item.id]?.unusable ?? 0),
        })),
      })
      toast(t('features.returns.confirmed'))
      onClose()
    } catch (error) {
      toast(error instanceof Error ? error.message : t('common.error'), 'alert')
    }
  }

  return (
    <Dialog
      closeOnBackdrop={false}
      open
      onClose={onClose}
      size="lg"
      title={t('features.returns.confirmTitle')}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button onClick={() => void submit()} disabled={confirm.isPending}>
            {t('common.save')}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <p className="text-sm text-muted-foreground">
          {t(scope.prefix === 'community' ? 'features.returns.communityConfirmHint' : 'features.returns.confirmHint', { area: parishReturn.sourceWorkAreaName })}
        </p>
        {parishReturn.items.map((item) => (
          <div key={item.id} className="grid grid-cols-[1fr_100px_100px] items-end gap-2">
            <div className="text-sm">
              <p className="font-medium text-foreground">{item.materialName}</p>
              <p className="text-xs text-muted-foreground">
                {formatQuantity(item.returnedQuantity)} {item.unit}
              </p>
            </div>
            <div>
              <Label htmlFor={`usable-${item.id}`}>{t('features.returns.usable')}</Label>
              <Input
                id={`usable-${item.id}`}
                type="number"
                min="0"
                step="0.01"
                value={lines[item.id]?.usable ?? ''}
                onChange={(event) =>
                  setLines((current) => ({ ...current, [item.id]: { ...current[item.id], usable: event.target.value } }))
                }
              />
            </div>
            <div>
              <Label htmlFor={`unusable-${item.id}`}>{t('features.returns.unusable')}</Label>
              <Input
                id={`unusable-${item.id}`}
                type="number"
                min="0"
                step="0.01"
                value={lines[item.id]?.unusable ?? ''}
                onChange={(event) =>
                  setLines((current) => ({ ...current, [item.id]: { ...current[item.id], unusable: event.target.value } }))
                }
              />
            </div>
          </div>
        ))}
      </div>
    </Dialog>
  )
}

function CancelDialog({ parishReturn, onClose }: { parishReturn: ParishReturnDto; onClose: () => void }) {
  const { t } = useTranslation()
  const toast = useToast()
  const cancel = useCancelParishReturn()
  const [reason, setReason] = useState('')

  const submit = async () => {
    try {
      await cancel.mutateAsync({
        parishReturnId: parishReturn.id,
        version: parishReturn.version,
        reason: reason.trim(),
      })
      toast(t('features.returns.cancelled'))
      onClose()
    } catch (error) {
      toast(error instanceof Error ? error.message : t('common.error'), 'alert')
    }
  }

  return (
    <Dialog
      closeOnBackdrop={false}
      open
      onClose={onClose}
      title={t('features.returns.cancelTitle')}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button onClick={() => void submit()} disabled={cancel.isPending || !reason.trim()}>
            {t('common.save')}
          </Button>
        </>
      }
    >
      <div>
        <Label htmlFor="return-cancel-reason">{t('features.returns.reason')}</Label>
        <Textarea id="return-cancel-reason" rows={3} value={reason} onChange={(event) => setReason(event.target.value)} />
      </div>
    </Dialog>
  )
}

export default function ParishReturnPage() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const { seasonId: headerSeasonId } = useSeasonContext()
  const { data: seasons = [] } = useSeasons()

  const [seasonId, setSeasonId] = useState(headerSeasonId ?? '')
  const [status, setStatus] = useState<ParishReturnStatus | ''>('')
  const [page, setPage] = useState(1)
  const pageSize = 15
  const [createOpen, setCreateOpen] = useState(false)
  const [confirmTarget, setConfirmTarget] = useState<ParishReturnDto | null>(null)
  const [cancelTarget, setCancelTarget] = useState<ParishReturnDto | null>(null)
  const [detailTarget, setDetailTarget] = useState<ParishReturnDto | null>(null)

  useEffect(() => {
    if (headerSeasonId) setSeasonId((current) => current || headerSeasonId)
  }, [headerSeasonId])

  useEffect(() => {
    if (seasonId) return
    const fallback = seasons.find((season) => season.status === 'ACTIVE') ?? seasons[0]
    if (fallback) setSeasonId(fallback.id)
  }, [seasonId, seasons])

  const { data, isPending, isError, error: scopeError, refetch } = useParishReturns(
    { seasonId: seasonId || undefined, status: status || undefined, page, size: pageSize },
    { enabled: Boolean(seasonId) },
  )

  const rows = data?.data ?? []
  const info = data?.page ?? { page: 1, size: pageSize, totalItems: 0, totalPages: 1 }
  const scope = useWarehouseScope()
  const returnsTitle = scope.name
    ? `${t('features.returns.title')} — ${scope.name}`
    : t('features.returns.title')
  const isParish = scope.writable
  const isOfficer = user?.role === 'MO'

  return (
    <div className="space-y-6">
      <PageHeader
        title={returnsTitle}
        sub={t(scope.prefix === 'community' ? 'features.returns.communitySub' : 'features.returns.sub')}
        actions={
          // 03/12/2026: phiếu trả vật tư là chức năng của thủ kho; ban hành giáo chỉ xác nhận nhận hàng.
  isOfficer && seasonId ? (
            <Button onClick={() => setCreateOpen(true)} className="flex items-center gap-2">
              <Undo2 className="size-4" />
              {t('features.returns.create')}
            </Button>
          ) : undefined
        }
      />

      <div className="flex flex-wrap items-center gap-2 rounded-card border border-border bg-card p-3">
        <select
          className={SELECT_CLS}
          value={seasonId}
          onChange={(event) => {
            setSeasonId(event.target.value)
            setPage(1)
          }}
        >
          <option value="">{t('features.returns.chooseSeason')}</option>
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
            setStatus(event.target.value as ParishReturnStatus | '')
            setPage(1)
          }}
        >
          <option value="">{t('features.returns.allStatuses')}</option>
          <option value="IN_TRANSIT">{t('features.returns.status.IN_TRANSIT')}</option>
          <option value="RECEIVED">{t('features.returns.status.RECEIVED')}</option>
          <option value="CANCELLED">{t('features.returns.status.CANCELLED')}</option>
        </select>
      </div>

      <div className="overflow-hidden rounded-card border border-border bg-card">
        {!seasonId ? (
          <EmptyState text={t('features.returns.chooseSeasonHint')} />
        ) : isPending ? (
          <div className="p-8 text-center text-sm text-muted-foreground">{t('common.loading')}</div>
        ) : isError ? (
          <div className="p-8 text-center text-sm text-destructive">
            <AlertCircle className="mx-auto mb-2 size-8 text-destructive/80" />
            <p>{t((scopeError as { code?: string })?.code === 'COMMUNITY_NOT_FOUND' ? 'warehouse.scopeUnavailable' : 'features.returns.loadError')}</p>
            <Button variant="outline" size="sm" onClick={() => refetch()} className="mt-4">
              {t('common.retry')}
            </Button>
          </div>
        ) : rows.length === 0 ? (
          <EmptyState text={t('features.returns.empty')} />
        ) : (
          <>
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-muted/40 text-xs font-semibold uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">{t('features.returns.issuedAt')}</th>
                  <th className="px-4 py-3">{t('features.returns.sourceArea')}</th>
                  <th className="px-4 py-3">{t('features.returns.lines')}</th>
                  <th className="px-4 py-3">{t('common.status')}</th>
                  <th className="px-4 py-3 text-center">{t('common.actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map((parishReturn) => (
                  <tr
                    key={parishReturn.id}
                    {...rowActivation(parishReturn, setDetailTarget)}
                    className={CLICKABLE_ROW}
                  >
                    <td className="px-4 py-3 text-xs text-muted-foreground">{viDateTime(parishReturn.issuedAt)}</td>
                    <td className="px-4 py-3 font-medium text-foreground">{parishReturn.sourceWorkAreaName}</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-col gap-0.5 text-xs text-muted-foreground">
                        {parishReturn.items.map((item) => (
                          <span key={item.id}>
                            {item.materialName}: {formatQuantity(item.returnedQuantity)} {item.unit}
                            {item.receivedUsableQuantity !== null && (
                              <span className="ml-1 text-emerald-600">
                                ({t('features.returns.receivedUsable')} {formatQuantity(item.receivedUsableQuantity)})
                              </span>
                            )}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex rounded-full border border-border bg-muted px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">
                        {t(`features.returns.status.${parishReturn.status}`)}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-center gap-1">
                        {isParish && parishReturn.status === 'IN_TRANSIT' && (
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-8 gap-1.5 text-xs"
                            onClick={() => setConfirmTarget(parishReturn)}
                          >
                            <PackageCheck className="size-3.5" />
                            {t('features.returns.receive')}
                          </Button>
                        )}
                        {isOfficer && parishReturn.status === 'IN_TRANSIT' && (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-8 gap-1.5 text-xs text-destructive"
                            onClick={() => setCancelTarget(parishReturn)}
                          >
                            {t('features.returns.cancel')}
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="flex items-center justify-between border-t border-border px-4 py-3 text-xs text-muted-foreground">
              <span>
                {t('features.returns.paginationInfo', {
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

      {createOpen && seasonId && (
        <CreateDialog seasonId={seasonId} isParish={isParish} onClose={() => setCreateOpen(false)} />
      )}
      {confirmTarget && <ConfirmDialog parishReturn={confirmTarget} onClose={() => setConfirmTarget(null)} />}
      {cancelTarget && <CancelDialog parishReturn={cancelTarget} onClose={() => setCancelTarget(null)} />}

      <DetailDialog
        open={detailTarget !== null}
        onClose={() => setDetailTarget(null)}
        title={t('features.returns.detailTitle')}
        subtitle={detailTarget?.sourceWorkAreaName}
        fields={
          detailTarget
            ? [
                { label: t('features.returns.issuedAt'), value: viDateTime(detailTarget.issuedAt) },
                { label: t('features.returns.sourceArea'), value: detailTarget.sourceWorkAreaName },
                { label: t('common.status'), value: t(`features.returns.status.${detailTarget.status}`) },
                {
                  label: t('features.returns.receivedConfirmedAtLabel'),
                  value: detailTarget.receivedConfirmedAt ? viDateTime(detailTarget.receivedConfirmedAt) : '—',
                },
                { label: t('features.returns.note'), value: detailTarget.note || '—' },
                { label: t('features.returns.cancelReasonLabel'), value: detailTarget.cancelReason || '—' },
              ]
            : []
        }
      >
        {detailTarget ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-2 py-2">{t('features.returns.material')}</th>
                  <th className="px-2 py-2 text-right">{t('features.returns.returnedCol')}</th>
                  <th className="px-2 py-2 text-right">{t('features.returns.usable')}</th>
                  <th className="px-2 py-2 text-right">{t('features.returns.unusable')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {detailTarget.items.map((item) => (
                  <tr key={item.id}>
                    <td className="px-2 py-2">{item.materialName}</td>
                    <td className="px-2 py-2 text-right font-mono tabular">
                      {formatQuantity(item.returnedQuantity)} {item.unit}
                    </td>
                    <td className="px-2 py-2 text-right font-mono tabular">
                      {item.receivedUsableQuantity === null ? '—' : formatQuantity(item.receivedUsableQuantity)}
                    </td>
                    <td className="px-2 py-2 text-right font-mono tabular">
                      {item.receivedUnusableQuantity === null ? '—' : formatQuantity(item.receivedUnusableQuantity)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </DetailDialog>
    </div>
  )
}
