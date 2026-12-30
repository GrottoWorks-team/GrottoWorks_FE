// Tổng quan trưởng nhóm vật tư (route /material-officer, index route).
// Dựng lại đúng frame "Vật tư — Dashboard Vật Tư (có Chart)" của KHOA.pen:
//   KPI Strip 6 thẻ → [TÌNH TRẠNG VẬT TƯ] Row Stock(2) → [QUY TRÌNH & NHỊP HOẠT ĐỘNG] Row Flow(3).
// Dữ liệu THẬT: /dashboards/materials (scope = khu mình phụ trách) cho vật tư/mua/quyên góp,
// /materials/{id}/allocation-history (TRANSFER_IN) cho nhập kho theo tuần.
// Không vẽ số ước lượng: chart nào chưa có nguồn thì hiện thẻ "chưa có API".
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useQueries } from '@tanstack/react-query'
import {
  AlertTriangle,
  ArrowUpRight,
  Boxes,
  ClipboardList,
  Layers,
  PackageCheck,
  PackageX,
  Truck,
  Warehouse,
} from 'lucide-react'
import { PageHeader } from '@/components/shared/PageHeader'
import { EmptyState } from '@/components/shared/EmptyState'
import { api } from '@/lib/api'
import { formatQuantity } from '@/lib/format'
import { useDashboardData, useMaterialDashboard } from './api'
import type { InventoryTransactionDto } from '@/features/materials/api'
import {
  BarRows,
  ChartCard,
  ColumnChart,
  KpiStrip,
  MiniList,
  PercentRing,
  SectionLabel,
  StockBars,
  type ColumnDatum,
  type MiniRow,
  type RowDatum,
} from './components/Charts'

const SELECT_CLS =
  'h-[38px] max-w-56 rounded-[11px] border border-[#DBE5D6] bg-white px-3 text-[12px] font-semibold text-[#2C463A] focus-visible:outline-none focus-visible:border-[#0A5C36]'

/** Mốc đầu tuần (thứ Hai) lùi `offset` tuần so với hôm nay. */
function weekStart(offset: number): Date {
  const now = new Date()
  now.setHours(0, 0, 0, 0)
  now.setDate(now.getDate() - ((now.getDay() + 6) % 7) - offset * 7)
  return now
}

export default function OfficerOverview() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const { areas, coverage, isPending, isError: areasError, refetch: refetchAreas, communityNameById } = useDashboardData({ withCommunities: true })

  const requestedAreaId = searchParams.get('area')
  const area = areas.find((a) => a.id === requestedAreaId) ?? areas[0] ?? null
  const {
    data: materialDashboard,
    isPending: materialPending,
    isError: materialError,
    refetch: refetchMaterials,
  } = useMaterialDashboard({ workAreaId: area?.id })

  const allLines = useMemo(() => materialDashboard?.lines ?? [], [materialDashboard])
  const shortageLines = useMemo(
    () => allLines.filter((line) => line.shortage > 0).sort((a, b) => b.shortage - a.shortage),
    [allLines],
  )
  const enoughLines = allLines.length - shortageLines.length
  const purchases = materialDashboard?.purchases
  const donations = materialDashboard?.donations

  // ── 1. Tồn kho so với yêu cầu — confirmedAvailable / required từng mặt hàng ──
  const stockRows = useMemo(
    () =>
      allLines.map((line) => ({
        label: line.materialName ?? line.materialCode ?? '—',
        unit: line.unit ?? null,
        available: line.confirmedAvailable,
        required: line.required,
      })),
    [allLines],
  )

  // ── 2. Cơ cấu mặt hàng — đếm theo tình trạng thật của từng dòng ──
  const pledgedLines = allLines.filter((line) => line.pledged > 0).length
  const enoughPercent = allLines.length ? (enoughLines / allLines.length) * 100 : 0

  // ── 3. Yêu cầu bổ sung theo trạng thái — 4 bộ đếm của PurchaseSummary ──
  const purchaseRows: RowDatum[] = purchases
    ? [
        { label: t('features.dashboards.chartPurchasePending'), value: purchases.pendingApproval, tone: 'gold' },
        { label: t('features.dashboards.chartPurchaseInProgress'), value: purchases.inProgress, tone: 'accent' },
        { label: t('features.dashboards.chartPurchaseCompleted'), value: purchases.completed },
        { label: t('status.REJECTED'), value: purchases.rejected, tone: 'muted' },
      ]
    : []
  const purchaseTotal = purchases
    ? purchases.pendingApproval + purchases.inProgress + purchases.completed + purchases.rejected
    : 0

  // ── 4. Nhập kho theo tuần — TRANSFER_IN của từng mặt hàng, gom 4 tuần gần nhất ──
  // BE chỉ có allocation-history theo TỪNG mặt hàng nên phải gọi N lần (5 mặt hàng = 5 request).
  const inboundQueries = useQueries({
    queries: allLines.map((line) => ({
      queryKey: ['material-history', line.materialId, area?.id ?? ''],
      queryFn: async () => {
        const qs = area?.id ? `?workAreaId=${area.id}` : ''
        const res = await api<{ data?: InventoryTransactionDto[] } | InventoryTransactionDto[]>(
          `/api/v1/materials/${line.materialId}/allocation-history${qs}`,
        )
        return Array.isArray(res) ? res : (res.data ?? [])
      },
      enabled: Boolean(area?.id),
    })),
  })
  const [chosenInboundUnit, setChosenInboundUnit] = useState('')
  const inboundUnits = [...new Set(allLines.map((line) => line.unit ?? ''))]
  const inboundUnit = inboundUnits.includes(chosenInboundUnit) ? chosenInboundUnit : inboundUnits[0] ?? ''
  const inboundPending = inboundQueries.some((query) => query.isPending)
  const inboundError = inboundQueries.some((query) => query.isError)
  const inboundWeeks: ColumnDatum[] = [0, 1, 2, 3].map((offset) => {
    const from = weekStart(3 - offset)
    const to = weekStart(2 - offset)
    let total = 0
    for (const [index, query] of inboundQueries.entries()) {
      if ((allLines[index]?.unit ?? '') !== inboundUnit) continue;
      for (const txn of query.data ?? []) {
        if (txn.transactionType !== 'TRANSFER_IN') continue
        const at = new Date(txn.transactionDate)
        if (at >= from && at < to) total += txn.quantity
      }
    }
    return {
      label: t('features.dashboards.chartWeekLabel', { n: offset + 1 }),
      value: total,
      tone: 'base' as const,
      display: formatQuantity(total, inboundUnit, 0),
    }
  })
  const inboundTotal = inboundWeeks.reduce((sum, week) => sum + week.value, 0)

  // ── 5. Hàng quyên góp sắp về — dòng còn thiếu; cam kết lấy từ `pledged` ──
  const incomingRows: MiniRow[] = shortageLines.map((line) => {
    const required = formatQuantity(line.required, line.unit ?? '', 0)
    return {
      title: line.materialName ?? line.materialCode ?? '—',
      sub: line.pledged > 0
        ? t('features.dashboards.chartIncomingRow', {
            required,
            unit: '',
            pledged: formatQuantity(line.pledged, undefined, 0),
          }).replace(/\s+/g, ' ').trim()
        : t('features.dashboards.chartIncomingNoPledge', { required }),
      dot: line.pledged > 0 ? '#12805A' : '#A33F37',
    }
  })

  const kpis = [
    {
      label: t('features.dashboards.kpiLines'),
      value: String(allLines.length),
      hint: t('features.dashboards.kpiInArea'),
      icon: <Layers />,
    },
    {
      label: t('features.dashboards.kpiEnough'),
      value: String(enoughLines),
      hint: t('features.dashboards.kpiReadyToBuild'),
      icon: <PackageCheck />,
    },
    {
      label: t('features.dashboards.kpiShortage'),
      value: String(shortageLines.length),
      hint: shortageLines.length
        ? shortageLines
            .slice(0, 2)
            .map((line) => line.materialName ?? line.materialCode ?? '—')
            .join(' · ')
        : t('features.dashboards.kpiShortageNames'),
      tone: shortageLines.length ? ('danger' as const) : undefined,
      icon: <PackageX />,
    },
    {
      label: t('features.dashboards.kpiPending'),
      value: String(purchases?.pendingApproval ?? 0),
      hint: t('features.dashboards.kpiRequests'),
      icon: <ClipboardList />,
    },
    {
      label: t('features.dashboards.kpiDonations'),
      value: String(donations?.openPledges ?? 0),
      hint: t('features.dashboards.kpiPledges'),
      icon: <Truck />,
    },
    {
      label: t('features.dashboards.kpiStock'),
      // 07/12/2026: đếm theo mặt hàng — không cộng lẫn mét/bao/cuộn thành con số vô nghĩa.
      value: String(
        new Set(
          allLines.filter((line) => line.confirmedAvailable > 0).map((line) => line.materialId),
        ).size,
      ),
      hint: t('features.dashboards.kpiUnits'),
      icon: <Warehouse />,
    },
  ]

  const selectArea = (areaId: string) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        if (areaId) next.set('area', areaId)
        else next.delete('area')
        return next
      },
      { replace: true },
    )
  }

  return (
    <div>
      <PageHeader
        title={
          area
            ? area.name.startsWith(t('features.areas.namePrefix'))
              ? area.name
              : t('features.dashboards.officerTitle', { name: area.name })
            : t('features.dashboards.officerTitleNoArea')
        }
        sub={
          area && communityNameById.get(area.communityId ?? '')
            ? t('features.dashboards.communityLabel', {
                name: communityNameById.get(area.communityId ?? ''),
                defaultValue: 'Cộng đoàn {{name}}',
              })
            : areas.length > 1
              ? t('features.dashboards.officerSubMulti', { count: areas.length })
              : t('features.dashboards.officerSub')
        }
        actions={
          area && (
            <>
              {areas.length > 1 && (
                <select
                  aria-label={t('features.tasks.area')}
                  value={area.id}
                  onChange={(e) => selectArea(e.target.value)}
                  className={SELECT_CLS}
                >
                  {areas.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                      {communityNameById.get(a.communityId ?? '')
                        ? ` · ${communityNameById.get(a.communityId ?? '')}`
                        : ''}
                    </option>
                  ))}
                </select>
              )}
              <button
                type="button"
                onClick={() => navigate('/material-officer/materials')}
                className="flex h-[36px] items-center gap-[7px] rounded-[11px] border border-[#DBE5D6] bg-white px-3 text-[11.5px] font-semibold text-[#2C463A] transition-colors hover:bg-[#F4F8F1]"
              >
                {t('features.dashboards.viewMaterials')}
                <ArrowUpRight className="size-[13px] text-[#3F7F5B]" aria-hidden />
              </button>
              <button
                type="button"
                onClick={() => navigate('/material-officer/purchases')}
                className="flex h-[36px] items-center gap-[7px] rounded-[11px] bg-[#0A5C36] px-3 text-[11.5px] font-bold text-white transition-colors hover:bg-[#0D7344]"
              >
                <ClipboardList className="size-[13px] text-[#F2D07A]" aria-hidden />
                {t('features.dashboards.createRequest', { defaultValue: 'Tạo yêu cầu' })}
              </button>
            </>
          )
        }
      />

      {areasError || (area && materialError) ? (
        <div role="alert" className="space-y-3 rounded-xl border border-destructive/30 bg-card p-5 text-sm">
          <p>{t('features.dashboards.loadFailed')}</p>
          <button type="button" className="font-semibold text-primary underline" onClick={() => void (areasError ? refetchAreas?.() : refetchMaterials())}>
            {t('common.retry')}
          </button>
        </div>
      ) : isPending || (area && materialPending) ? (
        <p className="py-10 text-center font-mono text-xs text-[#8AA298]">{t('common.loading')}</p>
      ) : !area ? (
        <div className="w-full rounded-[16px] border border-[#E3EAE0] bg-white">
          <EmptyState text={t('features.materials.noArea')} />
        </div>
      ) : (
        <div className="flex w-full flex-col gap-[16px]">
          <KpiStrip items={kpis} />

          <SectionLabel note={t('features.dashboards.sectionStockNote')}>
            {t('features.dashboards.sectionStock')}
          </SectionLabel>

          <div className="grid w-full gap-[14px] xl:grid-cols-2">
            <ChartCard
              id="mo-chart-stock"
              title={t('features.dashboards.chartStockTitle')}
              sub={t('features.dashboards.chartStockSub')}
              legend={[
                { label: t('features.dashboards.chartStockLegendAvailable'), color: '#1B6B45' },
                { label: t('features.dashboards.chartStockLegendMissing'), color: '#E9B949' },
              ]}
            >
              <StockBars
                rows={stockRows}
                emptyLabel={materialPending ? t('common.loading') : t('common.empty')}
                ariaLabel={t('features.dashboards.chartStockTitle')}
                enoughLabel={t('features.dashboards.chartEnoughShort')}
                shortLabel={(missing) => t('features.dashboards.chartShortLabel', { n: missing })}
              />
            </ChartCard>

            <ChartCard
              id="mo-chart-composition"
              title={t('features.dashboards.chartCompositionTitle')}
              sub={
                allLines.length
                  ? t('features.dashboards.chartCompositionSubCount', { n: allLines.length })
                  : t('features.dashboards.chartCompositionSub')
              }
            >
              <PercentRing
                percent={enoughPercent}
                label={t('features.dashboards.chartEnoughShort')}
                size={110}
                legendLayout="rows"
                ariaLabel={t('features.dashboards.chartCompositionTitle')}
                legend={[
                  { label: t('features.dashboards.chartEnough'), value: String(enoughLines), tone: 'dark' },
                  { label: t('features.dashboards.chartShortage'), value: String(shortageLines.length), tone: 'gold' },
                  { label: t('features.dashboards.chartPledged'), value: String(pledgedLines), tone: 'light' },
                ]}
              />
            </ChartCard>
          </div>

          <SectionLabel note={t('features.dashboards.sectionFlowNote')}>
            {t('features.dashboards.sectionFlow')}
          </SectionLabel>

          <div className="grid w-full gap-[14px] xl:grid-cols-3">
            <ChartCard
              id="mo-chart-purchases"
              title={t('features.dashboards.chartPurchaseTitle')}
              sub={
                purchaseTotal
                  ? t('features.dashboards.chartPurchaseCountSub', { count: purchaseTotal })
                  : t('features.dashboards.chartPurchaseSub')
              }
            >
              <BarRows
                rows={purchaseRows}
                max={purchaseTotal}
                trackWidth={170}
                labelWidth={120}
                valueWidth={40}
                emptyLabel={materialPending ? t('common.loading') : t('common.empty')}
                ariaLabel={t('features.dashboards.chartPurchaseTitle')}
              />
            </ChartCard>

            <ChartCard
              id="mo-chart-inbound"
              title={t('features.dashboards.chartInboundTitle')}
              sub={t('features.dashboards.chartInboundSub')}
            >
              {inboundUnits.length > 1 && (
                <label className="mb-3 flex items-center gap-2 text-sm">
                  {t('features.dashboards.inboundUnit')}
                  <select aria-label={t('features.dashboards.inboundUnit')} className={SELECT_CLS}
                    value={inboundUnit} onChange={(event) => setChosenInboundUnit(event.target.value)}>
                    {inboundUnits.map((unit) => <option key={unit} value={unit}>{unit || '—'}</option>)}
                  </select>
                </label>
              )}
              {inboundError ? <div role="alert" className="text-sm">
                <p>{t('features.dashboards.historyFailed')}</p>
                <button type="button" onClick={() => void Promise.all(inboundQueries.map(q => q.refetch()))}>{t('common.retry')}</button>
              </div> : inboundPending ? <p>{t('common.loading')}</p> : <ColumnChart
                data={inboundWeeks}
                foot={
                  inboundTotal > 0
                    ? t('features.dashboards.chartInboundFoot', {
                        total: formatQuantity(inboundTotal, inboundUnit, 0),
                      })
                    : undefined
                }
                emptyLabel={t('features.dashboards.chartInboundEmpty')}
                ariaLabel={t('features.dashboards.chartInboundTitle')}
              />}
            </ChartCard>

            <ChartCard
              id="mo-chart-incoming"
              title={t('features.dashboards.chartIncomingTitle')}
              sub={t('features.dashboards.chartIncomingSub')}
            >
              <MiniList
                rows={incomingRows}
                emptyLabel={
                  materialError
                    ? t('common.error')
                    : materialPending
                      ? t('common.loading')
                      : t('features.dashboards.chartIncomingEmpty')
                }
                ariaLabel={t('features.dashboards.chartIncomingTitle')}
              />
            </ChartCard>
          </div>

          {materialError ? (
            <button
              type="button"
              onClick={() => void refetchMaterials()}
              className="flex w-fit items-center gap-[6px] rounded-[9px] border border-[#EFCFC7] bg-[#FBEDEA] px-3 py-2 text-[10.5px] font-bold text-[#A33F37]"
            >
              <AlertTriangle className="size-[12px]" aria-hidden />
              {t('common.retry')}
            </button>
          ) : (
            <p className="text-[10px] leading-[15px] text-[#A3B4A9]">
              {t('features.dashboards.linesFoot', {
                defaultValue: '{{total}} mặt hàng · {{shortage}} thiếu hụt cần bổ sung',
                total: allLines.length,
                shortage: shortageLines.length,
              })}
              {' · '}
              {t('features.dashboards.officerAreas', { defaultValue: 'Khu vực phụ trách' })}: {coverage.total}
              {' · '}
              <Boxes className="inline size-[11px] align-[-1px] text-[#7C9287]" aria-hidden /> {area.name}
            </p>
          )}
        </div>
      )}
    </div>
  )
}
