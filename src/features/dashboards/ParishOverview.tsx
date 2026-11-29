// Tổng quan quản trị giáo xứ (route /parish, index route) — frame Pen "Tổng Quan Giáo Xứ — Dashboard".
// Bố cục đúng 4 hàng của frame:
//   KPI Strip 6 → [SỨC KHỎE MÙA & NHÂN SỰ] Row Readiness(2)
//              → [THỰC THI & TÀI CHÍNH]      Row Ops(3)
//              → [SO SÁNH MÙA & NHỊP HOẠT ĐỘNG] Row History(2)
//              → [PHÂN BỔ & CẢNH BÁO]        Row Alerts(3)
// Nguồn số (API thật, chỉ những gì tài khoản quản trị đọc được):
//   GET /seasons, /seasons/{id}/work-areas, /parishes/{id}/communities
//   GET /admin/users (tài khoản + vai trò gốc), /parish-inventory (tồn kho tổng)
// Bốn chart cần số tổng hợp báo cáo (`/dashboards/season`, `/reports/*`,
// `/self-purchases`) hiện trả 403 cho tài khoản quản trị → thẻ "chưa có API",
// KHÔNG vẽ số ước lượng.
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import {
  CalendarDays,
  CalendarRange,
  ChevronDown,
  CircleCheck,
  CircleX,
  Layers,
  MapPin,
  TriangleAlert,
  UserCog,
  Users,
} from 'lucide-react'
import { DataTable } from '@/components/shared/DataTable'
import { EmptyState } from '@/components/shared/EmptyState'
import { StatusTag } from '@/components/shared/StatusTag'
import { Card } from '@/components/ui/card'
import { useSeasons } from '@/features/season/api'
import { useAreas } from '@/features/areas/api'
import { useCommunities } from '@/features/communities/api'
import { useUsers } from '@/features/users/api'
import { useParish } from '@/features/parish/api'
import { useParishInventory } from '@/features/warehouse/api'
import { formatQuantity, viDate } from '@/lib/format'
import {
  BarRows,
  ChartCard,
  ColumnChart,
  KpiStrip,
  MiniList,
  NoApiCard,
  PercentRing,
  SectionLabel,
  StockBars,
  type MiniRow,
  type RowDatum,
} from './components/Charts'
import type { Season } from '@/types'

const HEAD = 'font-mono text-[9px] font-semibold uppercase tracking-[1.1px] text-[#8C9F94]'
const RULE = 'h-px w-full bg-[#ECF1E9]'

export default function ParishOverview() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { data: parish } = useParish()
  const { data: seasons = [], isPending } = useSeasons()
  const { data: areas = [] } = useAreas()
  const { data: communities = [] } = useCommunities()
  // Chỉ cần đếm + vai trò gốc → bỏ request danh mục kỹ năng.
  const { data: users = [] } = useUsers({ withSkills: false })

  // Mùa đang chạy làm mốc cho mọi con số của màn (mùa mới nhất nếu chưa có mùa ACTIVE).
  const focusSeason = useMemo(
    () => seasons.find((s) => s.status === 'ACTIVE') ?? seasons[0],
    [seasons],
  )
  // Chỉ tính khu của mùa đang xem — /work-areas của mọi mùa sẽ cộng sai.
  const focusAreas = useMemo(
    () => (focusSeason ? areas.filter((a) => a.seasonId === focusSeason.id) : areas),
    [areas, focusSeason],
  )

  const areaTotal = focusAreas.length
  const missingLeader = focusAreas.filter((a) => !a.leaderId).length
  const missingOfficer = focusAreas.filter((a) => !a.officerId).length
  const readyAreas = focusAreas.filter((a) => a.status === 'READY').length

  // ── Tồn kho giáo xứ: /parish-inventory trả sẵn available từng mặt hàng ──────
  // BE chặn `size` > 100 (PaginationRequest.MaxPageSize) → 400 nếu vượt; lấy 1 trang 100.
  // ADMIN là role không gắn giáo xứ → BE trả 422 PARISH_REQUIRED nếu thiếu `parishId`.
  const { data: inventory, isPending: inventoryPending } = useParishInventory(
    { seasonId: focusSeason?.id ?? '', parishId: parish?.id, size: 100 },
    { enabled: Boolean(focusSeason?.id && parish?.id) },
  )
  const inventoryRows = useMemo(
    () => (inventory?.data ?? []).map((row) => ({ label: row.materialName, available: row.confirmedAvailable })),
    [inventory],
  )

  // ── Tài khoản theo vai trò: đếm `rawRole` vì `role` đã normalize cho giao diện ──
  const roleRows = useMemo<RowDatum[]>(() => {
    const counts = new Map<string, number>()
    for (const account of users) {
      const code = (account.rawRole ?? 'VOLUNTEER').toUpperCase()
      counts.set(code, (counts.get(code) ?? 0) + 1)
    }
    const labelKey: Record<string, string> = {
      ADMIN: 'role.ADMIN',
      PARISH: 'role.PARISH',
      LEADER: 'role.LEADER',
      MO: 'role.MO',
      VOLUNTEER: 'role.VOLUNTEER',
    }
    return ['ADMIN', 'PARISH', 'LEADER', 'MO', 'VOLUNTEER']
      .filter((code) => counts.has(code))
      .map((code) => ({
        label: labelKey[code] ? t(labelKey[code]) : code,
        value: counts.get(code) ?? 0,
        display: String(counts.get(code) ?? 0),
        tone: code === 'ADMIN' ? ('accent' as const) : undefined,
      }))
  }, [users, t])

  // ── Độ sẵn sàng mùa: 5 tiêu chí, mỗi tiêu chí một phép so thật trên dữ liệu ──
  const criteria = useMemo(() => {
    const list = [
      { label: t('features.dashboards.criteriaLeader'), ok: areaTotal > 0 && missingLeader === 0 },
      { label: t('features.dashboards.criteriaOfficer'), ok: areaTotal > 0 && missingOfficer === 0 },
      { label: t('features.dashboards.criteriaReady'), ok: areaTotal > 0 && readyAreas === areaTotal },
      { label: t('features.dashboards.criteriaMandatory'), ok: readyAreas > 0 },
      { label: t('features.dashboards.criteriaCommunity'), ok: communities.length > 0 },
    ]
    return { list, rows: list.filter((item) => item.ok).length, total: list.length }
  }, [areaTotal, communities.length, missingLeader, missingOfficer, readyAreas, t])
  const readinessPercent = criteria.total ? (criteria.rows / criteria.total) * 100 : 0

  const criteriaRows: RowDatum[] = criteria.list.map((item) => ({
    label: item.label,
    value: 1,
    filled: item.ok ? 1 : 0,
    display: item.ok ? t('features.dashboards.chartPass') : t('features.dashboards.chartFail'),
  }))

  // ── So sánh các mùa: số khu vực từng mùa (dữ liệu thật, không suy diễn) ─────
  const seasonColumns = useMemo(() => {
    const bySeason = new Map<string, number>()
    for (const area of areas) {
      if (!area.seasonId) continue
      bySeason.set(area.seasonId, (bySeason.get(area.seasonId) ?? 0) + 1)
    }
    return seasons
      .filter((season) => bySeason.has(season.id))
      .slice(0, 4)
      .map((season) => ({
        label: `${season.name} ${season.year}`,
        value: bySeason.get(season.id) ?? 0,
        display: String(bySeason.get(season.id) ?? 0),
        tone: season.id === focusSeason?.id ? ('accent' as const) : ('base' as const),
      }))
      .reverse()
  }, [areas, focusSeason, seasons])

  // ── Độ phủ nhân sự: mỗi khu cần 1 trưởng khu + 1 trưởng nhóm vật tư ────────
  const coverageRows: RowDatum[] = useMemo(
    () =>
      focusAreas.slice(0, 6).map((area) => {
        const leader = Boolean(area.leaderId)
        const officer = Boolean(area.officerId)
        const have = Number(leader) + Number(officer)
        return {
          label: area.name,
          sub: t('features.dashboards.chartCoverageRow', { leader: leader ? 1 : 0, officer: officer ? 1 : 0 }),
          value: 2,
          filled: have,
          display: `${have}/2`,
        }
      }),
    [focusAreas, t],
  )

  // ── Việc cần xử lý: suy thẳng từ dữ liệu thiếu, không bịa việc ─────────────
  const todoRows: MiniRow[] = useMemo(() => {
    const rows: MiniRow[] = []
    if (missingLeader > 0) {
      rows.push({
        title: t('features.dashboards.todoMissingLeader'),
        sub: t('features.dashboards.todoCountAreas', { n: missingLeader }),
        dot: '#A33F37',
      })
    }
    if (missingOfficer > 0) {
      rows.push({
        title: t('features.dashboards.todoMissingOfficer'),
        sub: t('features.dashboards.todoCountAreas', { n: missingOfficer }),
        dot: '#C98A12',
      })
    }
    const notReady = areaTotal - readyAreas
    if (notReady > 0) {
      rows.push({
        title: t('features.dashboards.todoNotReady'),
        sub: t('features.dashboards.todoCountAreas', { n: notReady }),
        dot: '#C98A12',
      })
    }
    const locked = users.filter((account) => account.locked).length
    if (locked > 0) {
      rows.push({
        title: t('features.dashboards.todoLockedAccount'),
        sub: t('features.dashboards.todoLockedSub', { n: locked }),
        dot: '#A33F37',
      })
    }
    if (communities.length === 0) {
      rows.push({
        title: t('features.dashboards.criteriaCommunity'),
        sub: t('features.dashboards.todoNoCommunity'),
        dot: '#C98A12',
      })
    }
    return rows
  }, [areaTotal, communities.length, missingLeader, missingOfficer, readyAreas, t, users])

  const kpis = [
    {
      label: t('features.dashboards.kpiSeasonRunning'),
      value: String(seasons.length),
      hint: focusSeason?.name ?? t('features.dashboards.noSeason'),
      icon: <CalendarRange />,
    },
    {
      label: t('features.dashboards.kpiCommunities'),
      value: String(communities.length),
      hint: t('features.dashboards.kpiJoining'),
      icon: <Users />,
    },
    {
      label: t('features.dashboards.kpiAccounts'),
      value: String(users.length),
      hint: t('features.dashboards.kpiGranted'),
      icon: <UserCog />,
    },
    {
      label: t('features.dashboards.kpiAreas'),
      value: String(areaTotal),
      hint: t('features.dashboards.kpiAreasMissingStaff', { n: missingLeader + missingOfficer }),
      icon: <MapPin />,
    },
    {
      label: t('features.dashboards.kpiParishReadiness'),
      value: `${Math.round(readinessPercent)}%`,
      hint: t('features.dashboards.kpiCriteria', { ok: criteria.rows, total: criteria.total }),
      icon: <CircleCheck />,
    },
    {
      label: t('features.dashboards.kpiTasks'),
      value: '—',
      hint: t('features.dashboards.noApiReportsHint'),
      tone: 'warn' as const,
      icon: <Layers />,
    },
  ]

  const columns = useMemo(
    () => [
      {
        key: 'name',
        header: t('features.season.name'),
        render: (s: Season) => <span className="font-semibold">{s.name}</span>,
      },
      {
        key: 'year',
        header: t('features.season.year'),
        align: 'right' as const,
        render: (s: Season) => <span className="tabular">{s.year}</span>,
      },
      {
        key: 'status',
        header: t('common.status'),
        render: (s: Season) => <StatusTag status={s.status} />,
      },
      {
        key: 'startDate',
        header: t('features.season.startDate'),
        align: 'right' as const,
        render: (s: Season) => <span className="tabular">{viDate(s.startDate)}</span>,
      },
      {
        key: 'endDate',
        header: t('features.season.endDate'),
        align: 'right' as const,
        render: (s: Season) => <span className="tabular">{viDate(s.endDate)}</span>,
      },
    ],
    [t],
  )

  return (
    <div>
      {/* Page header — bản thiết kế Pen "Tổng Quan Giáo Xứ" */}
      <div className="mb-[16px] flex w-full items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-[25px] font-extrabold leading-[29px] tracking-[-0.7px] text-[#0B2E1F]">
            {t('features.dashboards.adminTitle')}
          </h1>
          <p className="text-[11.5px] leading-[15px] text-[#7C9287]">
            {parish ? `${parish.name} — ${t('features.dashboards.adminSub')}` : t('features.dashboards.adminSub')}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-[9px]">
          <button
            type="button"
            onClick={() => navigate('/parish/seasons')}
            className="flex h-[36px] items-center gap-[7px] rounded-[11px] border border-[#DBE5D6] bg-white px-3 transition-colors hover:bg-[#F4F8F1]"
          >
            <CalendarDays className="size-[13px] text-[#2C463A]" aria-hidden />
            <span className="max-w-[180px] truncate text-[11.5px] font-semibold text-[#2C463A]">
              {focusSeason?.name ?? t('nav.parish.seasons')}
            </span>
            <ChevronDown className="size-3 text-[#8AA298]" aria-hidden />
          </button>
          <button
            type="button"
            onClick={() => navigate('/parish/seasons?create=1')}
            className="flex h-[36px] items-center rounded-[11px] bg-[#0A5C36] px-3 text-[11.5px] font-bold text-white transition-colors hover:bg-[#0D7344]"
          >
            {t('features.dashboards.createSeason', { defaultValue: 'Tạo mùa mới' })}
          </button>
        </div>
      </div>

      {isPending ? (
        <p className="py-10 text-center font-mono text-xs text-[#8AA298]">{t('common.loading')}</p>
      ) : (
        <div className="flex w-full flex-col gap-[16px]">
          <KpiStrip items={kpis} />

          <SectionLabel note={t('features.dashboards.sectionHealthSeasonNote')}>
            {t('features.dashboards.sectionHealthSeason')}
          </SectionLabel>
          <div className="grid w-full gap-[14px] xl:grid-cols-2">
            <ChartCard
              id="parish-chart-readiness"
              title={t('features.dashboards.chartReadyTitle')}
              sub={t('features.dashboards.chartReadyCriteriaSub', { ok: criteria.rows, total: criteria.total })}
              legend={[
                { label: t('features.dashboards.chartPass'), color: '#0A5C36' },
                { label: t('features.dashboards.chartFail'), color: '#E9B949' },
              ]}
            >
              <div className="flex w-full items-center gap-[18px]">
                <PercentRing
                  percent={readinessPercent}
                  label={t('features.dashboards.ringReady')}
                  size={116}
                  ariaLabel={t('features.dashboards.chartReadyTitle')}
                />
                <div className="min-w-0 flex-1">
                  <BarRows
                    rows={criteriaRows}
                    max={1}
                    trackWidth={150}
                    trackHeight={14}
                    valueWidth={56}
                    ariaLabel={t('features.dashboards.chartReadyTitle')}
                  />
                </div>
              </div>
            </ChartCard>

            <ChartCard
              id="parish-chart-accounts"
              title={t('features.dashboards.chartAccountsTitle')}
              sub={t('features.dashboards.chartAccountsSubCount', {
                n: users.length,
                defaultValue: '{{n}} tài khoản · phân quyền RBAC',
              })}
            >
              <BarRows
                rows={roleRows}
                trackWidth={150}
                trackHeight={14}
                valueWidth={56}
                emptyLabel={t('common.empty')}
                ariaLabel={t('features.dashboards.chartAccountsTitle')}
              />
            </ChartCard>
          </div>

          <SectionLabel note={t('features.dashboards.sectionOpsNote')}>
            {t('features.dashboards.sectionOps')}
          </SectionLabel>
          <div className="grid w-full gap-[14px] xl:grid-cols-3">
            <NoApiCard
              id="parish-chart-task-status"
              title={t('features.dashboards.chartTaskStatusTitle')}
              sub={t('features.dashboards.chartTaskStatusSub')}
              message={t('features.dashboards.noApiFinance')}
              hint={t('features.dashboards.noApiReportsHint')}
            />

            <NoApiCard
              id="parish-chart-money"
              title={t('features.dashboards.chartMoneyTitle')}
              sub={t('features.dashboards.chartMoneySub')}
              message={t('features.dashboards.noApiFinance')}
              hint={t('features.dashboards.noApiFinanceHint')}
            />

            <ChartCard
              id="parish-chart-stock"
              title={t('features.dashboards.chartStockParishTitle')}
              sub={t('features.dashboards.chartStockParishSub', { n: inventoryRows.length })}
            >
              <StockBars
                rows={inventoryRows.map((row) => ({
                  label: row.label,
                  available: row.available,
                  required: row.available,
                  note: formatQuantity(row.available, undefined, 0),
                }))}
                emptyLabel={inventoryPending ? t('common.loading') : t('common.empty')}
                ariaLabel={t('features.dashboards.chartStockParishTitle')}
                enoughLabel={t('features.dashboards.chartEnoughShort')}
                shortLabel={(missing) => t('features.dashboards.chartShortLabel', { n: missing })}
                trackHeight={12}
              />
            </ChartCard>
          </div>

          <SectionLabel note={t('features.dashboards.sectionHistoryNote')}>
            {t('features.dashboards.sectionHistory')}
          </SectionLabel>
          <div className="grid w-full gap-[14px] xl:grid-cols-2">
            <ChartCard
              id="parish-chart-seasons"
              title={t('features.dashboards.chartSeasonCompareTitle')}
              sub={t('features.dashboards.chartSeasonCompareSub')}
            >
              <ColumnChart
                data={seasonColumns}
                plotHeight={158}
                barWidth={46}
                foot={t('features.dashboards.chartSeasonCompareFoot')}
                emptyLabel={t('common.empty')}
                ariaLabel={t('features.dashboards.chartSeasonCompareTitle')}
              />
            </ChartCard>

            <NoApiCard
              id="parish-chart-activity"
              title={t('features.dashboards.chartActivityTitle')}
              sub={t('features.dashboards.chartActivitySub')}
              message={t('features.dashboards.noApiSeries')}
              hint={t('features.dashboards.noApiSeriesHint')}
            />
          </div>

          <SectionLabel note={t('features.dashboards.sectionAlertsNote')}>
            {t('features.dashboards.sectionAlerts')}
          </SectionLabel>
          <div className="grid w-full gap-[14px] xl:grid-cols-3">
            <ChartCard
              id="parish-chart-coverage"
              title={t('features.dashboards.chartCoverageTitle')}
              sub={t('features.dashboards.chartCoverageSub')}
            >
              <BarRows
                rows={coverageRows}
                max={2}
                trackWidth={150}
                trackHeight={12}
                valueWidth={48}
                emptyLabel={t('features.dashboards.noAreas')}
                foot={t('features.dashboards.chartCoverageFoot')}
                ariaLabel={t('features.dashboards.chartCoverageTitle')}
              />
            </ChartCard>

            <ChartCard
              id="parish-chart-todo"
              title={t('features.dashboards.chartTodoTitle')}
              sub={t('features.dashboards.chartTodoSub', { n: todoRows.length })}
            >
              <MiniList
                rows={todoRows}
                emptyLabel={t('features.dashboards.chartTodoEmpty')}
                ariaLabel={t('features.dashboards.chartTodoTitle')}
              />
            </ChartCard>

            <NoApiCard
              id="parish-chart-top-materials"
              title={t('features.dashboards.chartTopMaterialsTitle')}
              sub={t('features.dashboards.chartTopMaterialsSub')}
              message={t('features.dashboards.noApiFinance')}
              hint={t('features.dashboards.noApiMaterialsHint')}
            />
          </div>

          {/* Bảng mùa — giữ nguyên khối danh sách của màn (Pen đặt ở dưới cùng) */}
          <div className="grid w-full gap-[14px] xl:grid-cols-2">
            <Card className="flex w-full flex-col gap-0 rounded-[16px] border-[#E3EAE0] bg-white shadow-[0px_1px_3px_#06281B0A]">
              <div className="flex w-full items-center justify-between gap-3 px-[15px] py-[13px]">
                <p className={HEAD}>{t('features.dashboards.seasonsList')}</p>
                <span className="flex w-fit items-center gap-[5px] rounded-full bg-[#F1F6EE] px-2 py-[3px] text-[10px] font-bold text-[#4F7A61]">
                  {seasons.length} {t('features.dashboards.seasonCount')}
                </span>
              </div>
              <div className={RULE} aria-hidden />
              <DataTable
                rows={seasons}
                columns={columns}
                pageSize={10}
                emptyText={isPending ? t('common.loading') : t('features.dashboards.noSeason')}
              />
            </Card>

            <Card className="flex w-full flex-col gap-0 rounded-[16px] border-[#E3EAE0] bg-white shadow-[0px_1px_3px_#06281B0A]">
              <div className="flex w-full items-center justify-between gap-3 px-[15px] py-[13px]">
                <p className={HEAD}>{t('features.dashboards.areaStatusBreakdown')}</p>
                <span className="flex w-fit items-center gap-[5px] rounded-full bg-[#F1F6EE] px-2 py-[3px] text-[10px] font-bold text-[#4F7A61]">
                  {areaTotal} {t('features.dashboards.areaUnit')}
                </span>
              </div>
              <div className={RULE} aria-hidden />
              <div className="flex w-full flex-col gap-[10px] px-[15px] pb-[14px] pt-[12px]">
                {areaTotal === 0 ? (
                  <EmptyState text={t('common.empty')} className="py-4" />
                ) : (
                  [
                    { key: 'ok', label: t('features.dashboards.chartPass'), value: readyAreas, dot: '#12805A' },
                    {
                      key: 'wait',
                      label: t('features.dashboards.todoNotReady'),
                      value: areaTotal - readyAreas,
                      dot: '#C98A12',
                    },
                    { key: 'leader', label: t('features.dashboards.missingLeader'), value: missingLeader, dot: '#A33F37' },
                    {
                      key: 'officer',
                      label: t('features.dashboards.missingMaterialOfficer'),
                      value: missingOfficer,
                      dot: '#A33F37',
                    },
                  ].map((row) => (
                    <div key={row.key} className="flex w-full items-center justify-between gap-2.5">
                      <span className="flex min-w-0 items-center gap-[6px]">
                        <span
                          className="size-[6px] shrink-0 rounded-full"
                          style={{ backgroundColor: row.dot }}
                          aria-hidden
                        />
                        <span className="truncate text-[10.5px] text-[#3B5348]">{row.label}</span>
                      </span>
                      <span className="shrink-0 font-mono text-[10.5px] font-bold text-[#0B2E1F]">{row.value}</span>
                    </div>
                  ))
                )}
              </div>
              <div className="flex w-full items-center gap-[6px] border-t border-[#ECF1E9] px-[15px] py-[11px]">
                {missingLeader + missingOfficer > 0 ? (
                  <>
                    <TriangleAlert className="size-[12px] shrink-0 text-[#C98A12]" aria-hidden />
                    <span className="text-[10px] leading-[14px] text-[#8A6412]">
                      {t('features.dashboards.kpiAreasMissingStaff', { n: missingLeader + missingOfficer })}
                    </span>
                  </>
                ) : (
                  <>
                    <CircleX className="hidden" aria-hidden />
                    <CircleCheck className="size-[12px] shrink-0 text-[#12805A]" aria-hidden />
                    <span className="text-[10px] leading-[14px] text-[#1B6B45]">
                      {t('features.dashboards.kpiAllAssigned')}
                    </span>
                  </>
                )}
                <span className="ml-auto font-mono text-[9px] text-[#96AAA0]">
                  {focusSeason ? viDate(focusSeason.startDate) : '—'}
                </span>
              </div>
            </Card>
          </div>
        </div>
      )}
    </div>
  )
}
