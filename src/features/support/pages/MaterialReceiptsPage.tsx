// Nhận vật tư hỗ trợ chéo cộng đoàn (/material-officer/support-materials).
// Luồng: LEADER duyệt vật tư → Resource tạo phiếu chuyển (IN_TRANSIT) → MO xác nhận số thực nhận
// (F-RES-20 POST /support-response-materials/{itemId}/confirm-receipt, chỉ usable vào kho).
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { PackageCheck } from 'lucide-react'
import { PageHeader } from '@/components/shared/PageHeader'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useToast } from '@/components/ui/toast'
import { useMaterials } from '@/features/materials/api'
import { useAreas } from '@/features/areas/api'
import { useCommunities } from '@/features/communities/api'
import { useSeasonContext } from '@/features/season/season-context'
import { ApiError } from '@/lib/api'
import { useConfirmSupportMaterialReceipt, useReconcileSupportMaterialReceipt, useSupportRequests, useSupportTransfer } from '../api'

interface PendingReceipt {
  itemId: string
  requestId: string
  requestLabel: string
  materialName: string
  unit: string
  approvedQuantity: number
  status: string
  /** Khu nhận vật tư + cộng đoàn gửi (nếu BE trả) — chỉ để hiển thị. */
  areaName: string
  communityName: string
}

const norm = (status: string) => status.toUpperCase()

export default function MaterialReceiptsPage() {
  const { t } = useTranslation()
  const toast = useToast()
  // 07/12/2026: chỉ lấy phiếu của mùa đang chọn (trước đây hiện cả vật tư các mùa trước).
  const { seasonId } = useSeasonContext()
  const { data: requests = [], isPending } = useSupportRequests({ size: 100, seasonId })
  const { data: materials = [] } = useMaterials()
  const { data: areas = [] } = useAreas()
  const { data: communities = [] } = useCommunities()
  const confirm = useConfirmSupportMaterialReceipt()
  const reconcile = useReconcileSupportMaterialReceipt()

  const [target, setTarget] = useState<PendingReceipt | null>(null)
  const [usable, setUsable] = useState('')
  const [unusable, setUnusable] = useState('0')
  const [note, setNote] = useState('')
  // Version dùng để If-Match là của phiếu chuyển bên Resource (support_transfer), KHÔNG phải version item TaskExecution.
  const { data: transfer, isPending: transferPending } = useSupportTransfer(target?.itemId, Boolean(target))

  const rows = useMemo<PendingReceipt[]>(() => {
    const materialOf = new Map(materials.map((m) => [m.id, m]))
    const areaOf = new Map(areas.map((a) => [a.id, a.name]))
    const communityOf = new Map(communities.map((c) => [c.id, c.name]))
    return requests.flatMap((request) =>
      (request.responses ?? []).flatMap((response) =>
        response.materials
          .filter((item) => norm(item.status) === 'APPROVED')
          .map((item) => {
            const material = materialOf.get(item.materialId)
            return {
              itemId: item.id,
              requestId: request.id,
              requestLabel: `#${request.id.slice(0, 8)}`,
              materialName: material?.name ?? item.materialId.slice(0, 8),
              unit: material?.unit ?? '',
              approvedQuantity: item.approvedQuantity ?? item.offeredQuantity,
              status: item.status,
              areaName: areaOf.get(request.workAreaId) ?? '—',
              communityName:
                (response.respondingCommunityId && communityOf.get(response.respondingCommunityId)) || '—',
            }
          }),
      ),
    )
  }, [requests, materials, areas, communities])

  const openConfirm = (row: PendingReceipt) => {
    setTarget(row)
    setUsable(String(row.approvedQuantity))
    setUnusable('0')
    setNote('')
  }

  const onSubmit = async () => {
    if (!target || !transfer) return
    try {
      await confirm.mutateAsync({
        itemId: target.itemId,
        version: transfer.version,
        usableQuantity: Math.max(0, Number(usable) || 0),
        unusableQuantity: Math.max(0, Number(unusable) || 0),
        note: note.trim() || undefined,
      })
      // Resource đã ghi nhận; yêu cầu hỗ trợ thuộc TaskExecution nên đồng bộ ngay để không phải chờ event/worker.
      try {
        const synced = await reconcile.mutateAsync({ itemId: target.itemId })
        toast(
          t('features.supportReceipts.savedWithStatus', {
            status: t(`status.${synced.status}`, { defaultValue: synced.status }),
          }),
        )
      } catch {
        toast(t('features.supportReceipts.savedPendingSync'))
      }
      setTarget(null)
    } catch (error) {
      toast(error instanceof ApiError ? error.message : t('common.error'), 'alert')
    }
  }

  return (
    <div>
      <PageHeader
        title={t('features.supportReceipts.title')}
        sub={t('features.supportReceipts.sub')}
        actions={
          <span className="flex w-fit items-center rounded-full bg-[#F7F4E7] px-[9px] py-1 text-[10px] font-bold text-[#9A6A0C]">
            {t('features.supportReceipts.countChip', { defaultValue: '{{count}} lượt', count: rows.length })}
          </span>
        }
      />

      <section id="mo-support-card" className="w-full overflow-hidden rounded-[16px] border border-[#E3EAE0] bg-white shadow-[0px_1px_2px_#06281B0A]">
        <div className="flex w-full items-center justify-between gap-3 px-4 py-[14px]">
          <span className="text-[9.5px] font-semibold uppercase tracking-[1.1px] text-[#8C9F94]">
            {t('features.supportReceipts.cardHead', { defaultValue: 'Vật tư hỗ trợ chờ nhận' })}
          </span>
          <span className="flex w-fit items-center rounded-full bg-[#F7F4E7] px-[9px] py-1 text-[10px] font-bold text-[#9A6A0C]">
            {t('features.supportReceipts.countChip', { defaultValue: '{{count}} lượt', count: rows.length })}
          </span>
        </div>
        <div className="h-px w-full bg-[#ECF1E9]" />
        <div className="flex w-full items-center gap-3 bg-[#F7F9F5] px-4 py-[10px]">
          {[
            { key: 'area', label: t('features.supportReceipts.colArea', { defaultValue: 'Khu vực' }), w: 'min-w-0 flex-1' },
            { key: 'community', label: t('features.supportReceipts.colCommunity', { defaultValue: 'Cộng đoàn hỗ trợ' }), w: 'min-w-0 flex-1' },
            { key: 'material', label: t('features.supportReceipts.colMaterial', { defaultValue: 'Vật tư' }), w: 'min-w-0 flex-1' },
            { key: 'qty', label: t('features.supportReceipts.colQuantity', { defaultValue: 'Số lượng' }), w: 'w-[120px] shrink-0' },
            { key: 'actions', label: t('common.actions'), w: 'w-[100px] shrink-0 text-right' },
          ].map((col) => (
            <span
              key={col.key}
              className={`${col.w} whitespace-nowrap font-mono text-[9px] font-semibold uppercase tracking-[1px] text-[#8C9F94]`}
            >
              {col.label}
            </span>
          ))}
        </div>

        {isPending ? (
          <p className="py-10 text-center font-mono text-xs text-[#8AA298]">{t('common.loading')}</p>
        ) : rows.length === 0 ? (
          <div className="flex flex-col items-center gap-[9px] px-4 py-12 text-center">
            <PackageCheck className="size-6 text-[#C2D0C4]" aria-hidden />
            <span className="text-[12px] font-semibold text-[#7C9287]">
              {t('features.supportReceipts.emptyTitle', { defaultValue: 'Không có vật tư hỗ trợ nào chờ nhận.' })}
            </span>
            <span className="w-[380px] max-w-full text-[10px] leading-[15px] text-[#A3B4A9]">
              {t('features.supportReceipts.emptyHint', {
                defaultValue: 'Khi cộng đoàn khác gửi vật tư hỗ trợ, bạn xác nhận số lượng thực nhận tại đây.',
              })}
            </span>
          </div>
        ) : (
          <ul className="flex w-full flex-col">
            {rows.map((row) => (
              <li
                key={row.itemId}
                className="flex w-full flex-wrap items-center gap-3 border-b border-[#F0F4EC] px-4 py-[11px] last:border-0 sm:flex-nowrap"
              >
                <span className="min-w-0 flex-1 truncate text-[11.5px] font-semibold text-[#0B2E1F]">{row.areaName}</span>
                <span className="min-w-0 flex-1 truncate text-[11px] text-[#5C7468]">{row.communityName}</span>
                <span className="min-w-0 flex-1 truncate text-[11px] text-[#233A2E]">
                  {row.materialName}
                  <span className="ml-1 font-mono text-[9.5px] text-[#A3B4A9]">({row.unit})</span>
                </span>
                <span className="w-[120px] shrink-0 font-mono text-[11px] text-[#233A2E]">
                  {t('features.supportReceipts.approved', { qty: row.approvedQuantity })}
                </span>
                <span className="flex w-[100px] shrink-0 justify-end">
                  <button
                    type="button"
                    onClick={() => openConfirm(row)}
                    className="flex h-[26px] items-center gap-[4px] rounded-[8px] bg-[#0A5C36] px-2 text-[10px] font-bold text-white transition-colors hover:bg-[#0D7344]"
                  >
                    <PackageCheck className="size-[11px]" aria-hidden />
                    {t('features.supportReceipts.confirm')}
                  </button>
                </span>
              </li>
            ))}
          </ul>
        )}

        <div className="flex w-full items-center justify-between border-t border-[#ECF1E9] px-4 py-[11px]">
          <span className="text-[10.5px] text-[#96AAA0]">
            {t('features.supportReceipts.footNote', {
              defaultValue: 'Chỉ số lượng dùng được mới vào kho; số hỏng ghi riêng.',
            })}
          </span>
        </div>
      </section>

      {target && (
        <Dialog
          closeOnBackdrop={false}
          open
          onClose={() => setTarget(null)}
          title={t('features.supportReceipts.dialogTitle')}
          footer={
            <>
              <Button variant="outline" onClick={() => setTarget(null)}>
                {t('common.cancel')}
              </Button>
              <Button disabled={confirm.isPending || transferPending} onClick={onSubmit}>
                {t('common.save')}
              </Button>
            </>
          }
        >
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              {target.materialName} · {target.requestLabel} ·{' '}
              {t('features.supportReceipts.approved', { qty: target.approvedQuantity })} {target.unit}
            </p>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label htmlFor="receipt-usable">{t('features.supportReceipts.usable')}</Label>
                <Input
                  id="receipt-usable"
                  type="number"
                  min={0}
                  value={usable}
                  onChange={(e) => setUsable(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="receipt-unusable">{t('features.supportReceipts.unusable')}</Label>
                <Input
                  id="receipt-unusable"
                  type="number"
                  min={0}
                  value={unusable}
                  onChange={(e) => setUnusable(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label htmlFor="receipt-note">{t('features.supportReceipts.note')}</Label>
              <textarea
                id="receipt-note"
                rows={2}
                maxLength={2000}
                className="w-full rounded-md border border-border bg-card px-3 py-2 text-sm text-foreground transition-colors focus-visible:outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </div>
          </div>
        </Dialog>
      )}
    </div>
  )
}
