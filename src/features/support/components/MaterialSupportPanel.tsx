// 02/12/2026 — luồng vật tư giữa các khu:
//  • MO: thấy yêu cầu vật tư của KHU KHÁC, đối chiếu tồn/thiếu của khu mình rồi gửi đề nghị chuyển.
//  • LEADER: duyệt đề nghị chuyển vật tư TỪ khu mình (khu nguồn) trước khi khu đích duyệt số lượng.
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ArrowRightLeft, Check } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useToast } from '@/components/ui/toast'
import { useAuth } from '@/lib/auth'
import { useScopedAreas } from '@/features/areas/api'
import { useInventory, useMaterials } from '@/features/materials/api'
import { useSeasonContext } from '@/features/season/season-context'
import { formatQuantity } from '@/lib/format'
import {
  useApproveSupportMaterialSource,
  usePendingSourceOffers,
  useRespondMaterialSupport,
  useSupportRequests,
} from '../api'
import type { SupportRequest } from '@/types'

const OPEN_STATUSES = ['PUBLISHED', 'PARTIALLY_FULFILLED']

export function MaterialSupportPanel({ mode }: { mode: 'offer' | 'approve' }) {
  return mode === 'offer' ? <OfferPanel /> : <ApprovePanel />
}

function OfferPanel() {
  const { t } = useTranslation()
  const toast = useToast()
  const { user } = useAuth()
  const { data: areas = [] } = useScopedAreas()
  const { data: materials = [] } = useMaterials()
  // 07/12/2026: chỉ đề nghị chuyển vật tư cho yêu cầu của mùa đang chọn.
  const { seasonId } = useSeasonContext()
  const { data: requests = [] } = useSupportRequests({ supportType: 'MATERIAL', seasonId })
  const respond = useRespondMaterialSupport()

  const myAreas = useMemo(() => areas.filter((a) => a.officerId === user?.id), [areas, user?.id])
  const myAreaIds = useMemo(() => new Set(myAreas.map((a) => a.id)), [myAreas])
  const others = useMemo(
    () => requests.filter((r) => OPEN_STATUSES.includes(r.status) && !myAreaIds.has(r.workAreaId)),
    [requests, myAreaIds],
  )

  const [target, setTarget] = useState<SupportRequest | null>(null)
  const [sourceAreaId, setSourceAreaId] = useState('')
  const [quantities, setQuantities] = useState<Record<string, number>>({})
  const [note, setNote] = useState('')
  const { data: stock } = useInventory(sourceAreaId ? { workAreaId: sourceAreaId, size: 100 } : undefined)
  const stockByMaterial = useMemo(
    () => new Map((stock?.data ?? []).map((row) => [row.materialId, row])),
    [stock],
  )
  const areaName = (id: string) => areas.find((a) => a.id === id)?.name ?? id
  const materialName = (id: string) => materials.find((m) => m.id === id)?.name ?? id

  const openOffer = (request: SupportRequest) => {
    setTarget(request)
    setSourceAreaId(myAreas[0]?.id ?? '')
    setQuantities(
      Object.fromEntries((request.materials ?? []).map((row) => [row.id, row.requiredQuantity])),
    )
    setNote('')
  }

  const submit = async () => {
    if (!target || !sourceAreaId) return
    const items = (target.materials ?? [])
      .map((row) => ({ requestMaterialId: row.id, offeredQuantity: Number(quantities[row.id] ?? 0) }))
      .filter((row) => row.offeredQuantity > 0)
    if (items.length === 0) {
      toast(t('features.support.material.qtyRequired'), 'alert')
      return
    }
    try {
      await respond.mutateAsync({
        requestId: target.id,
        sourceWorkAreaId: sourceAreaId,
        items,
        note: note.trim() || undefined,
      })
      toast(t('features.support.material.submitted'))
      setTarget(null)
    } catch {
      toast(t('common.error'), 'alert')
    }
  }

  if (others.length === 0) return null

  return (
    <Card className="mb-4 p-4">
      <p className="text-sm font-semibold text-foreground">{t('features.support.material.otherTitle')}</p>
      <p className="mt-1 text-xs text-muted-foreground">{t('features.support.material.otherHint')}</p>
      <ul className="mt-3 space-y-2">
        {others.map((request) => (
          <li
            key={request.id}
            className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border px-3 py-2"
          >
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold">{areaName(request.workAreaId)}</p>
              <p className="truncate text-[11px] text-muted-foreground">
                {(request.materials ?? [])
                  .map((row) => `${materialName(row.materialId)} × ${formatQuantity(row.requiredQuantity)}`)
                  .join(' · ')}
              </p>
            </div>
            <Button size="sm" variant="secondary" onClick={() => openOffer(request)}>
              <ArrowRightLeft aria-hidden />
              {t('features.support.material.offer')}
            </Button>
          </li>
        ))}
      </ul>

      {target && (
        <Dialog
          closeOnBackdrop={false}
          open
          onClose={() => setTarget(null)}
          title={t('features.support.material.dialogTitle', { area: areaName(target.workAreaId) })}
          footer={
            <>
              <Button variant="outline" onClick={() => setTarget(null)}>
                {t('common.cancel')}
              </Button>
              <Button onClick={() => void submit()} disabled={respond.isPending || !sourceAreaId}>
                {t('common.save')}
              </Button>
            </>
          }
        >
          <div className="space-y-3">
            <div>
              <Label htmlFor="offer-source">{t('features.support.material.sourceArea')}</Label>
              <select
                id="offer-source"
                value={sourceAreaId}
                onChange={(event) => setSourceAreaId(event.target.value)}
                className="mt-1 h-10 w-full rounded-md border border-border bg-card px-3 text-sm"
              >
                {myAreas.map((area) => (
                  <option key={area.id} value={area.id}>
                    {area.name}
                  </option>
                ))}
              </select>
            </div>
            {(target.materials ?? []).map((row) => {
              const balance = stockByMaterial.get(row.materialId)
              return (
                <div key={row.id} className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold">{materialName(row.materialId)}</span>
                    <span className="text-[11px] text-muted-foreground">
                      {t('features.support.material.need', { n: row.requiredQuantity })}
                    </span>
                  </div>
                  {balance && (
                    <p className="text-[11px] text-muted-foreground">
                      {t('features.support.material.stockLine', {
                        available: balance.unallocated,
                        shortage: balance.shortage,
                        unit: balance.unit,
                      })}
                    </p>
                  )}
                  <Input
                    type="number"
                    min={0}
                    step="0.01"
                    value={quantities[row.id] ?? 0}
                    onChange={(event) =>
                      setQuantities((current) => ({ ...current, [row.id]: Number(event.target.value) }))
                    }
                    aria-label={t('features.support.material.offeredQty')}
                  />
                </div>
              )
            })}
            <Input
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder={t('features.purchases.note')}
              aria-label={t('features.purchases.note')}
            />
          </div>
        </Dialog>
      )}
    </Card>
  )
}

function ApprovePanel() {
  const { t } = useTranslation()
  const toast = useToast()
  const { data: offers = [] } = usePendingSourceOffers()
  const approve = useApproveSupportMaterialSource()
  const { data: areas = [] } = useScopedAreas()
  const { data: materials = [] } = useMaterials()

  const areaName = (id: string) => areas.find((a) => a.id === id)?.name ?? id
  const materialName = (id: string) => materials.find((m) => m.id === id)?.name ?? id

  if (offers.length === 0) return null

  const handleApprove = async (offer: (typeof offers)[number]) => {
    try {
      await approve.mutateAsync({
        requestId: offer.requestId,
        itemId: offer.itemId,
        version: offer.version,
      })
      toast(t('features.support.material.sourceApproved'))
    } catch {
      toast(t('common.error'), 'alert')
    }
  }

  return (
    <Card className="mb-4 p-4">
      <p className="text-sm font-semibold text-foreground">{t('features.support.material.pendingTitle')}</p>
      <p className="mt-1 text-xs text-muted-foreground">{t('features.support.material.pendingHint')}</p>
      <ul className="mt-3 space-y-2">
        {offers.map((offer) => (
          <li
            key={offer.itemId}
            className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border px-3 py-2"
          >
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold">
                {materialName(offer.materialId)} × {offer.offeredQuantity}
              </p>
              <p className="truncate text-[11px] text-muted-foreground">
                {areaName(offer.sourceWorkAreaId)} → {areaName(offer.targetWorkAreaId)}
              </p>
            </div>
            <Button size="sm" onClick={() => void handleApprove(offer)} disabled={approve.isPending}>
              <Check aria-hidden />
              {t('features.support.material.approveSource')}
            </Button>
          </li>
        ))}
      </ul>
    </Card>
  )
}
