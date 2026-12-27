// Sổ cân đối tồn kho vật tư (/material-officer/inventory)
// D2: GET /api/v1/inventory (PARISH, LEADER, MO)
// D1: POST /api/v1/inventory/opening-stock (Dialog)
// D3: GET /api/v1/materials/{materialId}/allocation-history (Drawer)
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  AlertCircle,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  History,
  Layers,
  Plus,
  Receipt,
  SlidersHorizontal,
} from 'lucide-react'
import { PageHeader } from '@/components/shared/PageHeader'
import { EmptyState } from '@/components/shared/EmptyState'
import { DetailDialog } from '@/components/shared/DetailDialog'
import { CLICKABLE_ROW, rowActivation } from '@/components/shared/rowActivation'
import { Button } from '@/components/ui/button'
import {
  useInventory,
  useMaterialCatalog,
  type InventoryBalanceDto,
} from '../api'
import { useSeasons } from '@/features/season/api'
import { useSeasonContext, useSeasonLocked } from '@/features/season/season-context'
import { useAreas } from '@/features/areas/api'
import { useCommunities } from '@/features/communities/api'
import { useUsers } from '@/features/users/api'
import { useTasks } from '@/features/tasks/api'
import { useAuth } from '@/lib/auth'
import { formatQuantity, formatVnd } from '@/lib/format'
import { InventoryAdjustDialog } from './InventoryAdjustDialog'
import { MaterialHistoryDrawer } from './MaterialHistoryDrawer'
import { SelfPurchaseDialog, type TaskReimbursementOption } from './SelfPurchaseDialog'
import { useSelfPurchases } from '../selfPurchaseApi'
import { AreaDetailDialog } from '@/features/areas/components/AreaDetailDialog'
import { useParishDistributions } from '@/features/warehouse/api'

export default function MaterialInventoryPage() {
  const { t } = useTranslation()

  const [page, setPage] = useState(1)
  const pageSize = 15

  // Bộ lọc mùa: mặc định = mùa đang chọn trên header (đồng bộ với các trang role
  // khác); dropdown của trang vẫn cho đổi riêng — `''` = tất cả mùa.
  const { seasonId: headerSeasonId } = useSeasonContext()
  // 05/12/2026: mùa đã chốt → BE chặn điều chỉnh kho và ghi vật tư tự mua.
  const seasonLocked = useSeasonLocked()
  const [selectedSeason, setSelectedSeason] = useState(headerSeasonId ?? '')
  const [selectedWorkArea, setSelectedWorkArea] = useState('')
  const [selectedMaterial, setSelectedMaterial] = useState('')
  const [onlyShortage, setOnlyShortage] = useState(false)

  // Sub-dialog & Drawer state
  const [adjustOpen, setAdjustOpen] = useState(false)
  const [selfPurchaseOpen, setSelfPurchaseOpen] = useState(false)
  const [taskReimbursementOpen, setTaskReimbursementOpen] = useState(false)
  const [historyTarget, setHistoryTarget] = useState<InventoryBalanceDto | null>(null)
  const [detailRow, setDetailRow] = useState<InventoryBalanceDto | null>(null)
  const [detailAreaId, setDetailAreaId] = useState<string | null>(null)

  // Đổi mùa ở header → đi theo (và bỏ khu vực đã chọn vì khu thuộc mùa cũ).
  const headerSeasonRef = useRef(headerSeasonId)
  useEffect(() => {
    if (headerSeasonRef.current === headerSeasonId) return
    headerSeasonRef.current = headerSeasonId
    setSelectedSeason(headerSeasonId ?? '')
    setSelectedWorkArea('')
    setPage(1)
  }, [headerSeasonId])

  // Master data for filters
  const { data: seasons = [] } = useSeasons()
  const { data: areas = [], isPending: areasPending } = useAreas(selectedSeason ? [selectedSeason] : undefined)
  // 03/12/2026: MO/trưởng khu cần biết khu thuộc giáo họ/cộng đoàn nào (trước đây chỉ thấy tên khu).
  const { data: communities = [] } = useCommunities()
  const communityNameOf = (id?: string | null) =>
    (id ? communities.find((c) => c.id === id)?.name : '') ?? ''
  // 26/11/2026: MO chỉ thấy vật tư của khu mình phụ trách — không lộ khu của người khác.
  const { user } = useAuth()
  const myAreas = useMemo(
    () => (user?.role === 'MO' ? areas.filter((area) => area.officerId === user.id) : areas),
    [areas, user?.id, user?.role],
  )
  useEffect(() => {
    if (areasPending) return
    if (selectedWorkArea && !myAreas.some(area => area.id === selectedWorkArea)) {
      setSelectedWorkArea('')
      setPage(1)
      setAdjustOpen(false)
      setSelfPurchaseOpen(false)
      setTaskReimbursementOpen(false)
      setHistoryTarget(null)
      setDetailRow(null)
      setDetailAreaId(null)
      return
    }
    if (selectedWorkArea) return
    if (myAreas.length === 1) setSelectedWorkArea(myAreas[0].id)
  }, [myAreas, selectedWorkArea, areasPending])
  const { data: catalogResult } = useMaterialCatalog({ page: 1, size: 100 })
  const catalogMaterials = catalogResult?.data || []

  // Inventory balance data (D2)
  const {
    data: inventoryResult,
    isPending,
    isError,
    refetch,
  } = useInventory({
    page,
    size: pageSize,
    seasonId: selectedSeason || undefined,
    workAreaId: selectedWorkArea || undefined,
    materialId: selectedMaterial || undefined,
    onlyShortage: onlyShortage ? true : undefined,
  })

  // Phiếu kho tổng đã xuất nhưng khu chưa xác nhận nhận — nhắc MO xử lý.
  const { data: pendingDistributions } = useParishDistributions({ status: 'IN_TRANSIT', size: 100 })
  const pendingCount = pendingDistributions?.data?.length ?? 0

  // Vật tư người khác tự mua (ngoài luồng purchase request) của khu đang chọn.
  const { data: selfPurchases = [] } = useSelfPurchases({ workAreaId: selectedWorkArea || undefined }, {
    enabled: Boolean(selectedWorkArea),
  })
  const selfPurchaseTotal = selfPurchases.reduce((sum, receipt) => sum + receipt.totalCost, 0)
  const selectedAreaName = areas.find((area) => area.id === selectedWorkArea)?.name
  const { data: areaTasks = [] } = useTasks(selectedWorkArea || undefined)
  const { data: users = [] } = useUsers({ enabled: taskReimbursementOpen, withSkills: false })
  const taskReimbursementOptions: TaskReimbursementOption[] = areaTasks
    .filter((task) => task.backendStatus === 'IN_PROGRESS')
    .map((task) => ({
      id: task.id,
      title: task.title,
      leaderName: users.find((candidate) => candidate.id === task.createdByUserId)?.name ?? '',
      leaderUserId: task.createdByUserId,
    }))

  const rows = inventoryResult?.data || []
  const pageInfo = inventoryResult?.page || {
    page: 1,
    size: pageSize,
    totalItems: 0,
    totalPages: 1,
  }

  // Summary figures
  const totalShortageCount = useMemo(() => {
    return rows.filter((r) => r.shortage > 0).length
  }, [rows])

  return (
    <div>
      <PageHeader
        title={t('features.inventory.title')}
        sub={t('features.inventory.sub')}
        actions={
          <>
            <select
              className="h-[38px] max-w-44 rounded-[11px] border border-[#DBE5D6] bg-white px-3 text-[12px] font-semibold text-[#2C463A] focus-visible:outline-none focus-visible:border-[#0A5C36]"
              value={selectedSeason}
              aria-label={t('features.inventory.allSeasons')}
              onChange={(e) => {
                setSelectedSeason(e.target.value)
                setPage(1)
              }}
            >
              <option value="">{t('features.inventory.allSeasons')}</option>
              {seasons.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setAdjustOpen(true)}
              disabled={seasonLocked}
              className="flex h-[38px] items-center gap-[7px] rounded-[11px] border border-[#DBE5D6] bg-white px-3 text-[12px] font-semibold text-[#2C463A] transition-colors hover:bg-[#F4F8F1] disabled:opacity-55"
            >
              <SlidersHorizontal className="size-[13px] text-[#3F7F5B]" aria-hidden />
              {t('features.inventory.adjustBtn')}
            </button>
            <button
              type="button"
              onClick={() => setSelfPurchaseOpen(true)}
              disabled={!selectedWorkArea || seasonLocked}
              title={!selectedWorkArea ? t('features.selfPurchase.chooseAreaFirst') : undefined}
              className="flex h-[38px] items-center gap-[7px] rounded-[11px] bg-[#0A5C36] px-3 text-[12px] font-bold text-white shadow-[0px_6px_14px_#0A5C362E] transition-colors hover:bg-[#0D7344] disabled:opacity-55"
            >
              <Plus className="size-[13px] text-[#F2D07A]" aria-hidden />
              {t('features.selfPurchase.entryBtn')}
            </button>
            <button
              type="button"
              onClick={() => setTaskReimbursementOpen(true)}
              disabled={!selectedWorkArea || taskReimbursementOptions.length === 0 || seasonLocked}
              title={
                !selectedWorkArea
                  ? t('features.selfPurchase.chooseAreaFirst')
                  : taskReimbursementOptions.length === 0
                    ? t('features.selfPurchase.noRunningTasks')
                    : undefined
              }
              className="flex h-[38px] items-center gap-[7px] rounded-[11px] border border-[#DBE5D6] bg-white px-3 text-[12px] font-semibold text-[#2C463A] transition-colors hover:bg-[#F4F8F1] disabled:opacity-55"
            >
              <Receipt className="size-[13px] text-[#3F7F5B]" aria-hidden />
              {t('features.selfPurchase.taskReimbursementEntryBtn')}
            </button>
          </>
        }
      />

      <div className="flex w-full flex-col gap-[16px]">
        {pendingCount > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[#EDD9A6] bg-[#FCF3DE] p-[9px_12px]">
            <span className="text-[10.5px] text-[#8A6412]">
              {t('features.inventory.pendingDistributions', { count: pendingCount })}
            </span>
            <a href="/material-officer/distributions" className="text-[10.5px] font-bold text-[#9A6A0C] underline">
              {t('features.inventory.openDistributions')}
            </a>
          </div>
        )}

        {/* Vật tư người khác tự mua — chỉ hiện khi đã chọn khu (cần scope để ghi nhận). */}
        {selectedWorkArea && selfPurchases.length > 0 && (
          <section className="w-full overflow-hidden rounded-[14px] border border-[#E3EAE0] bg-white">
            <div className="flex flex-wrap items-baseline justify-between gap-2 px-4 py-[12px]">
              <span className="font-mono text-[9px] font-semibold uppercase tracking-[1.1px] text-[#8C9F94]">
                {t('features.selfPurchase.recentTitle')}
              </span>
              <span className="font-mono text-[10px] text-[#7C9287]">
                {t('features.selfPurchase.recentTotal', { count: selfPurchases.length, amount: formatVnd(selfPurchaseTotal) })}
              </span>
            </div>
            <div className="h-px w-full bg-[#ECF1E9]" />
            <ul className="flex w-full flex-col">
              {selfPurchases.slice(0, 5).map((receipt) => (
                <li
                  key={receipt.id}
                  className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F0F4EC] px-4 py-[9px] text-[10.5px] last:border-0"
                >
                  <span className="truncate text-[#233A2E]">
                    {receipt.purchaseDate} · {receipt.buyerName}
                    {receipt.supplierName ? ` · ${receipt.supplierName}` : ''}
                  </span>
                  <span className="font-mono text-[10px] text-[#7C9287]">
                    {t('features.selfPurchase.lineCount', { count: receipt.items.length })} · {formatVnd(receipt.totalCost)}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section id="mo-inventory-card" className="w-full overflow-hidden rounded-[16px] border border-[#E3EAE0] bg-white shadow-[0px_1px_2px_#06281B0A]">
          <div className="flex w-full flex-wrap items-center justify-between gap-3 px-4 py-[14px]">
            <span className="text-[9.5px] font-semibold uppercase tracking-[1.1px] text-[#8C9F94]">
              {t('features.inventory.cardHead', { defaultValue: 'Cân đối tồn kho' })}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <select
                className="h-[26px] max-w-[190px] rounded-[8px] border border-[#E7EEE3] bg-[#F7F9F5] px-2 text-[10px] text-[#6B8175]"
                value={selectedWorkArea}
                aria-label={t('features.inventory.allWorkAreas')}
                onChange={(e) => {
                  setSelectedWorkArea(e.target.value)
                  setPage(1)
                }}
              >
                <option value="">{t('features.inventory.allWorkAreas')}</option>
                {myAreas.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name?.trim() || t('features.areas.areaFallback', { id: a.id.slice(0, 8) })}
                    {communityNameOf(a.communityId) ? ` · ${communityNameOf(a.communityId)}` : ''}
                  </option>
                ))}
              </select>
              <select
                className="h-[26px] max-w-[190px] rounded-[8px] border border-[#E7EEE3] bg-[#F7F9F5] px-2 text-[10px] text-[#6B8175]"
                value={selectedMaterial}
                aria-label={t('features.inventory.allMaterials')}
                onChange={(e) => {
                  setSelectedMaterial(e.target.value)
                  setPage(1)
                }}
              >
                <option value="">{t('features.inventory.allMaterials')}</option>
                {catalogMaterials.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.code} - {m.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => {
                  setOnlyShortage((v) => !v)
                  setPage(1)
                }}
                aria-pressed={onlyShortage}
                className={`flex h-[26px] items-center gap-[5px] rounded-full border px-[9px] text-[10px] font-semibold transition-colors ${
                  onlyShortage
                    ? 'border-[#EFCFC7] bg-[#FBEDEA] text-[#A33F37]'
                    : 'border-[#E7EEE3] bg-[#F7F9F5] text-[#8AA298] hover:text-[#0B2E1F]'
                }`}
              >
                <AlertTriangle className="size-[10px]" aria-hidden />
                {t('features.inventory.onlyShortage')}
              </button>
              <span
                className={`flex w-fit items-center rounded-full px-[9px] py-1 text-[10px] font-bold ${
                  totalShortageCount ? 'bg-[#FBEDEA] text-[#A33F37]' : 'bg-[#F1F6EE] text-[#4F7A61]'
                }`}
              >
                {t('features.inventory.shortageCountChip', {
                  defaultValue: '{{count}} thiếu hụt',
                  count: totalShortageCount,
                })}
              </span>
            </div>
          </div>
          <div className="h-px w-full bg-[#ECF1E9]" />
          <div className="flex w-full items-center gap-[10px] bg-[#F7F9F5] px-4 py-[10px]">
            <span className="min-w-0 flex-1 whitespace-nowrap font-mono text-[9px] font-semibold uppercase tracking-[1px] text-[#8C9F94]">
              {t('features.inventory.colWorkArea')}
            </span>
            <span className="min-w-0 flex-1 whitespace-nowrap font-mono text-[9px] font-semibold uppercase tracking-[1px] text-[#8C9F94]">
              {t('features.inventory.colMaterial')}
            </span>
            <span className="w-[60px] shrink-0 whitespace-nowrap font-mono text-[9px] font-semibold uppercase tracking-[1px] text-[#8C9F94]">
              {t('features.inventory.colUnit')}
            </span>
            <span className="w-[72px] shrink-0 whitespace-nowrap text-right font-mono text-[9px] font-semibold uppercase tracking-[1px] text-[#8C9F94]">
              {t('features.inventory.colRequired')}
            </span>
            <span className="w-[72px] shrink-0 whitespace-nowrap text-right font-mono text-[9px] font-semibold uppercase tracking-[1px] text-[#8C9F94]">
              {t('features.inventory.colAvailable')}
            </span>
            <span className="w-[72px] shrink-0 whitespace-nowrap text-right font-mono text-[9px] font-semibold uppercase tracking-[1px] text-[#8C9F94]">
              {t('features.inventory.colAllocated')}
            </span>
            <span className="w-[112px] shrink-0 whitespace-nowrap font-mono text-[9px] font-semibold uppercase tracking-[1px] text-[#8C9F94]">
              {t('features.inventory.colShortage')}
            </span>
            <span className="w-[92px] shrink-0 whitespace-nowrap text-right font-mono text-[9px] font-semibold uppercase tracking-[1px] text-[#8C9F94]">
              {t('common.actions')}
            </span>
          </div>

          {isPending ? (
            <p className="py-10 text-center font-mono text-xs text-[#8AA298]">{t('common.loading')}</p>
          ) : isError ? (
            <div className="py-10 text-center">
              <AlertCircle className="mx-auto mb-2 size-8 text-[#B4483F]/80" aria-hidden />
              <p className="text-[11.5px] text-[#B4483F]">{t('features.inventory.loadError')}</p>
              <Button variant="outline" size="sm" onClick={() => refetch()} className="mt-4">
                {t('common.retry')}
              </Button>
            </div>
          ) : rows.length === 0 ? (
            <div className="py-8">
              <EmptyState text={t('features.inventory.empty')} />
            </div>
          ) : (
            <>
              <ul className="flex w-full flex-col">
                {rows.map((row) => {
                  const isShortage = row.shortage > 0
                  return (
                    <li
                      key={`${row.workAreaId}-${row.materialId}`}
                      {...rowActivation(row, setDetailRow)}
                      className={`flex w-full items-center gap-[10px] border-b border-[#F0F4EC] px-4 py-[11px] last:border-0 ${CLICKABLE_ROW}`}
                    >
                      <span className="flex min-w-0 flex-1 items-center gap-[6px]">
                        <Layers className="size-[12px] shrink-0 text-[#A3B4A9]" aria-hidden />
                        <span className="min-w-0 truncate text-[11px] text-[#2C463A]">
                          {row.workAreaName || row.workAreaId}
                          {communityNameOf(areas.find((a) => a.id === row.workAreaId)?.communityId)
                            ? ` · ${communityNameOf(areas.find((a) => a.id === row.workAreaId)?.communityId)}`
                            : ''}
                        </span>
                      </span>
                      <span className="flex min-w-0 flex-1 items-center gap-[7px]">
                        <span className="w-fit shrink-0 rounded-[5px] bg-[#F3F6F1] px-[6px] py-[2px] font-mono text-[8.5px] font-bold tracking-[0.5px] text-[#52705F]">
                          {row.materialCode}
                        </span>
                        <span className="min-w-0 truncate text-[11.5px] font-semibold text-[#0B2E1F]">
                          {row.materialName}
                        </span>
                      </span>
                      <span className="w-[60px] shrink-0 font-mono text-[10px] text-[#7C9287]">{row.unit}</span>
                      <span className="w-[72px] shrink-0 text-right font-mono text-[11px] text-[#233A2E]">
                        {row.required}
                      </span>
                      <span className="w-[72px] shrink-0 text-right font-mono text-[11px] font-semibold text-[#233A2E]">
                        {row.confirmedAvailable}
                      </span>
                      <span className="w-[72px] shrink-0 text-right font-mono text-[11px] text-[#7C9287]">
                        {row.allocated}
                      </span>
                      <span className="w-[112px] shrink-0">
                        <span
                          className={`inline-flex items-center rounded-full border px-2 py-[3px] text-[9.5px] font-semibold ${
                            isShortage
                              ? 'border-[#EFCFC7] bg-[#FBEDEA] text-[#A33F37]'
                              : 'border-[#CBE3D2] bg-[#E9F4EC] text-[#1B6B45]'
                          }`}
                        >
                          {isShortage ? (
                            <>
                              {t('features.inventory.shortagePrefix', { defaultValue: 'Thiếu' })} {row.shortage} {row.unit}
                            </>
                          ) : (
                            t('features.inventory.sufficientBadge')
                          )}
                        </span>
                      </span>
                      <span className="flex w-[92px] shrink-0 items-center justify-end gap-[4px]">
                        <button
                          type="button"
                          onClick={() => setHistoryTarget(row)}
                          title={t('features.inventory.viewHistory')}
                          aria-label={t('features.inventory.viewHistory')}
                          className="grid size-6 place-items-center rounded-[7px] text-[#5C7468] transition-colors hover:bg-[#EDF4EA] hover:text-[#0A5C36]"
                        >
                          <History className="size-[12px]" aria-hidden />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDetailAreaId(row.workAreaId)}
                          title={t('features.inventory.viewRequirements')}
                          aria-label={t('features.inventory.viewRequirements')}
                          className="grid size-6 place-items-center rounded-[7px] text-[#5C7468] transition-colors hover:bg-[#EDF4EA] hover:text-[#0A5C36]"
                        >
                          <Layers className="size-[12px]" aria-hidden />
                        </button>
                      </span>
                    </li>
                  )
                })}
              </ul>

              <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#ECF1E9] px-4 py-[11px]">
                <span className="text-[10.5px] text-[#96AAA0]">
                  {t('features.inventory.paginationInfo', {
                    from: (pageInfo.page - 1) * pageInfo.size + 1,
                    to: Math.min(pageInfo.page * pageInfo.size, pageInfo.totalItems),
                    total: pageInfo.totalItems,
                  })}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={pageInfo.page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    aria-label={t('common.previous', { defaultValue: 'Trước' })}
                    className="grid size-6 place-items-center rounded-[7px] border border-[#DBE5D6] bg-white text-[#3F7F5B] disabled:opacity-40"
                  >
                    <ChevronLeft className="size-3" aria-hidden />
                  </button>
                  <span className="font-mono text-[10px] text-[#6B8175]">
                    {pageInfo.page}/{Math.max(1, pageInfo.totalPages)}
                  </span>
                  <button
                    type="button"
                    disabled={pageInfo.page >= pageInfo.totalPages}
                    onClick={() => setPage((p) => p + 1)}
                    aria-label={t('common.next', { defaultValue: 'Sau' })}
                    className="grid size-6 place-items-center rounded-[7px] border border-[#DBE5D6] bg-white text-[#3F7F5B] disabled:opacity-40"
                  >
                    <ChevronRight className="size-3" aria-hidden />
                  </button>
                </div>
              </div>
            </>
          )}
        </section>
      </div>

      {/* D1b: Dialog điều chỉnh tồn kho (hỏng / mất / thanh lý) */}
      {adjustOpen && (
        <InventoryAdjustDialog
          open
          onClose={() => {
            setAdjustOpen(false)
            refetch()
          }}
          defaultWorkAreaId={selectedWorkArea}
          defaultMaterialId={selectedMaterial}
        />
      )}

      {/* D3: Drawer Lịch sử giao dịch */}
      <MaterialHistoryDrawer
        open={Boolean(historyTarget)}
        onClose={() => setHistoryTarget(null)}
        materialId={historyTarget?.materialId}
        materialCode={historyTarget?.materialCode}
        materialName={historyTarget?.materialName}
        unit={historyTarget?.unit}
      />

      {/* Chi tiết khu vực & Nhu cầu vật tư (E1, E2, E3, E4) */}
      <AreaDetailDialog areaId={detailAreaId} open={Boolean(detailAreaId)} onClose={() => setDetailAreaId(null)} />

      <DetailDialog
        open={detailRow !== null}
        onClose={() => setDetailRow(null)}
        title={t('features.inventory.detailTitle')}
        subtitle={detailRow ? `${detailRow.materialCode} · ${detailRow.workAreaName}` : undefined}
        fields={
          detailRow
            ? [
                { label: t('features.inventory.colWorkArea'), value: detailRow.workAreaName },
                { label: t('features.inventory.colMaterial'), value: `${detailRow.materialCode} — ${detailRow.materialName}` },
                { label: t('features.inventory.colUnit'), value: detailRow.unit },
                { label: t('features.inventory.colRequired'), value: formatQuantity(detailRow.required) },
                { label: t('features.inventory.colAvailable'), value: formatQuantity(detailRow.confirmedAvailable) },
                { label: t('features.inventory.colAllocated'), value: formatQuantity(detailRow.allocated) },
                { label: t('features.inventory.colUnallocated'), value: formatQuantity(detailRow.unallocated) },
                { label: t('features.inventory.colShortage'), value: formatQuantity(detailRow.shortage) },
              ]
            : []
        }
      />

      {/* Vật tư người khác tự mua (26/11/2026) */}
      {selfPurchaseOpen && selectedWorkArea && (
        <SelfPurchaseDialog
          workAreaId={selectedWorkArea}
          workAreaName={selectedAreaName}
          open
          onClose={() => {
            setSelfPurchaseOpen(false)
            refetch()
          }}
        />
      )}
      {taskReimbursementOpen && selectedWorkArea && (
        <SelfPurchaseDialog
          workAreaId={selectedWorkArea}
          workAreaName={selectedAreaName}
          taskReimbursementOptions={taskReimbursementOptions}
          open
          onClose={() => setTaskReimbursementOpen(false)}
        />
      )}
    </div>
  )
}
