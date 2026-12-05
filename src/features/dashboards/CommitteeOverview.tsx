// Tổng quan ban hành giáo (route /community) — frame Pen "Mùa — Dashboard Mùa (có Chart)".
// Bố cục đúng 4 hàng của frame:
//   KPI Strip 6 → [SỨC KHỎE MÙA & NHÂN SỰ] Row Health(2)
//              → [VẬT TƯ & TÀI CHÍNH]      Row Supply(2)
//              → [TIẾN ĐỘ & NHỊP HOẠT ĐỘNG] Row Activity(2)
// Nguồn số (tất cả đều là API thật):
//   GET /dashboards/season       → nhiệm vụ/khu, readiness, volunteers
//   GET /reports/materials       → tiến độ vật tư theo khu
//   GET /seasons/{id}/finance-statement → đã chi (tự mua + Ban phụ trách mua)
//   GET /seasons                 → ngân sách mùa
//   GET /users, /communities     → nhân sự theo cộng đoàn
// Chart "Nhịp hoạt động 7 ngày" chưa có nguồn → thẻ "chưa có API", không vẽ số ước lượng.
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { CalendarRange, CircleCheck, Layers, MapPin, TrendingUp, Users } from 'lucide-react'
import { PageHeader } from '@/components/shared/PageHeader'
import { EmptyState } from '@/components/shared/EmptyState'
import { useSeasonContext } from '@/features/season/season-context'
import { useFinanceStatement } from '@/features/finance/statementApi'
import { useOperationalReport } from '@/features/reports/api'
import { useUsers } from '@/features/users/api'
import { formatVnd } from '@/lib/format'
import { useDashboardData, useSeasonDashboard } from './api'
import {
  BarRows,
  ChartCard,
  KpiStrip,
  NoApiCard,
  PercentRing,
  SectionLabel,
  StackedColumns,
  type RowDatum,
} from './components/Charts'

/** Rút gọn tiền cho ô KPI hẹp của Pen — đơn vị đọc từ i18n, không viết cứng. */
function useCompactVnd() {
  const { t } = useTranslation()
  return (value: number): string => {
    if (value >= 1_000_000_000) {
      return t('features.dashboards.compactBillion', { n: Math.round(value / 1_000_000_000) })
    }
    if (value >= 1_000_000) {
      return t('features.dashboards.compactMillion', { n: Math.round(value / 1_000_000) })
    }
    if (value >= 1_000) return t('features.dashboards.compactThousand', { n: Math.round(value / 1_000) })
    return String(Math.round(value))
  }
}

export default function CommitteeOverview() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { season } = useSeasonContext()
  const { areas, coverage, communities, isPending } = useDashboardData({ withCommunities: true })
  const { data: dashboard, isPending: dashboardPending } = useSeasonDashboard(season?.id)
  // Nhân sự theo cộng đoàn: đếm tài khoản thật theo `communityId` của /users.
  const { data: users = [] } = useUsers({ withSkills: false })
  const materialsReport = useOperationalReport('materials', season?.id)
  // 06/12/2026: yêu cầu bổ sung không gắn tiền — "đã chi" lấy từ quyết toán mùa.
  const { data: statement } = useFinanceStatement(season?.id)

  const summary = dashboard?.summary
  const compactVnd = useCompactVnd()
  const budget = season?.budget ?? 0
  const spent = (statement?.selfPurchaseCost ?? 0) + (statement?.parishPurchaseCost ?? 0)
  const budgetPercent = budget > 0 ? (spent / budget) * 100 : 0

  // ── Tiến độ vật tư theo khu: mỗi khu một thanh, xanh = mặt hàng đã đủ ────────
  const areaMaterialRows = useMemo<RowDatum[]>(() => {
    const byArea = new Map<string, { total: number; covered: number }>()
    for (const row of materialsReport.data?.rows ?? []) {
      const required = Number(row.required ?? 0) || 0
      if (required <= 0) continue
      const name = String(row.workArea ?? '—')
      const acc = byArea.get(name) ?? { total: 0, covered: 0 }
      acc.total += 1
      if ((Number(row.confirmedAvailable ?? 0) || 0) >= required) acc.covered += 1
      byArea.set(name, acc)
    }
    return [...byArea.entries()].map(([label, v]) => ({
      label,
      value: v.total,
      filled: v.covered,
      display: `${v.covered}/${v.total}`,
    }))
  }, [materialsReport.data])

  // ── Nhân sự theo cộng đoàn: số khu + số tài khoản (đếm từ /users) ────────────
  const peopleRows = useMemo<RowDatum[]>(() => {
    const counts = new Map<string, number>()
    for (const user of users) {
      if (!user.communityId) continue
      counts.set(user.communityId, (counts.get(user.communityId) ?? 0) + 1)
    }
    return communities.map((community) => {
      const areaCount = areas.filter((a) => a.communityId === community.id).length
      const people = counts.get(community.id) ?? 0
      return {
        label: community.name,
        sub: t('features.dashboards.chartCommunityRow', {
          areas: areaCount,
          people,
          defaultValue: '{{areas}} khu · {{people}} tài khoản',
        }),
        value: people,
        display: String(people),
        tone: areaCount > 0 ? ('accent' as const) : ('muted' as const),
      }
    })
  }, [areas, communities, t, users])

  // ── Nhiệm vụ theo khu: cột chồng xong (xanh) / đang mở (vàng) ───────────────
  const tasksByArea = useMemo(
    () =>
      (dashboard?.workAreas ?? []).map((area) => ({
        label: area.name,
        done: area.completed,
        open: Math.max(0, area.tasks - area.completed),
      })),
    [dashboard],
  )
  const tasksFoot = useMemo(() => {
    const list = dashboard?.workAreas ?? []
    if (list.length === 0) return undefined
    return t('features.dashboards.chartTasksByAreaFoot', {
      done: list.reduce((sum, a) => sum + a.completed, 0),
      total: list.reduce((sum, a) => sum + a.tasks, 0),
    })
  }, [dashboard, t])

  // ── Độ sẵn sàng: 5 tiêu chí của Pen, mỗi tiêu chí đúng/sai từ dữ liệu thật ──
  const criteria = useMemo(() => {
    const ready = summary?.readiness
    const list = [
      { label: t('features.dashboards.criteriaLeader'), ok: areas.length > 0 && coverage.missingLeader === 0 },
      { label: t('features.dashboards.criteriaOfficer'), ok: areas.length > 0 && coverage.missingMaterialOfficer === 0 },
      {
        label: t('features.dashboards.criteriaReady'),
        ok: (ready?.ready ?? 0) > 0 && (summary?.workAreas ?? 0) === ready?.ready,
      },
      { label: t('features.dashboards.criteriaMandatory'), ok: (ready?.failedMandatoryItems ?? 0) === 0 && (ready?.ready ?? 0) > 0 },
      { label: t('features.dashboards.criteriaCommunity'), ok: (dashboard?.communities ?? []).length > 0 },
    ]
    return {
      rows: list.map<RowDatum>((item) => ({
        label: item.label,
        value: 1,
        filled: item.ok ? 1 : 0,
        display: item.ok ? t('features.dashboards.chartPass') : t('features.dashboards.chartFail'),
      })),
      ok: list.filter((item) => item.ok).length,
      total: list.length,
    }
  }, [areas.length, coverage, dashboard, summary, t])
  const readinessPercent = criteria.total ? (criteria.ok / criteria.total) * 100 : 0

  const progressPercent = summary?.tasks.progressPercent ?? 0
  const readyAreas = summary?.readiness.ready ?? 0
  const areaTotal = summary?.workAreas ?? coverage.total

  const kpis = [
    {
      label: t('features.dashboards.kpiInSeason'),
      value: String(coverage.total),
      hint: t('features.dashboards.kpiSettingUp'),
      icon: <MapPin />,
    },
    {
      label: t('features.dashboards.kpiMissingLeader'),
      value: String(coverage.missingLeader),
      hint: coverage.missingLeader ? t('features.dashboards.kpiNeedPerson') : t('features.dashboards.kpiAllAssigned'),
      tone: coverage.missingLeader ? ('danger' as const) : undefined,
      icon: <Users />,
    },
    {
      label: t('features.dashboards.kpiMissingOfficer'),
      value: String(coverage.missingMaterialOfficer),
      hint: coverage.missingMaterialOfficer
        ? t('features.dashboards.kpiNeedPerson')
        : t('features.dashboards.kpiAllAssigned'),
      tone: coverage.missingMaterialOfficer ? ('danger' as const) : undefined,
      icon: <Layers />,
    },
    {
      label: t('features.dashboards.kpiStaffed'),
      value: String(coverage.fullyStaffed),
      hint: t('features.dashboards.kpiReadyToBuild'),
      icon: <CircleCheck />,
    },
    {
      label: t('features.dashboards.kpiReadiness'),
      value: `${Math.round(progressPercent)}%`,
      hint: t('features.dashboards.kpiReadyAreas', { ready: readyAreas, total: areaTotal }),
      icon: <TrendingUp />,
    },
    {
      label: t('features.dashboards.kpiBudget'),
      value: budget > 0 ? compactVnd(budget) : '—',
      hint: budget > 0 ? t('features.dashboards.kpiBudgetSpent', { spent: compactVnd(spent) }) : t('features.dashboards.chartBudgetEmpty'),
      icon: <CalendarRange />,
    },
  ]

  if (isPending) {
    return (
      <div>
        <PageHeader title={t('features.dashboards.committeeTitle')} sub={t('features.dashboards.committeeSub')} />
        <p className="py-10 text-center font-mono text-xs text-[#8AA298]">{t('common.loading')}</p>
      </div>
    )
  }

  if (!season) {
    return (
      <div>
        <PageHeader title={t('features.dashboards.committeeTitle')} sub={t('features.dashboards.committeeSub')} />
        <div className="rounded-[16px] border border-[#E3EAE0] bg-white">
          <EmptyState text={t('features.dashboards.noSeason')} />
        </div>
      </div>
    )
  }

  return (
    <div>
      <PageHeader
        title={t('features.dashboards.committeeTitle')}
        sub={season.name}
        actions={
          <button
            type="button"
            onClick={() => navigate('/community/areas')}
            className="flex h-[36px] items-center rounded-[11px] border border-[#DBE5D6] bg-white px-3 text-[11.5px] font-semibold text-[#2C463A] transition-colors hover:bg-[#F4F8F1]"
          >
            {t('features.dashboards.viewAllAreas')}
          </button>
        }
      />

      <div className="flex w-full flex-col gap-[16px]">
        <KpiStrip items={kpis} />

        <SectionLabel note={t('features.dashboards.sectionHealthSeasonNote')}>
          {t('features.dashboards.sectionHealthSeason')}
        </SectionLabel>
        <div className="grid w-full gap-[14px] xl:grid-cols-2">
          <ChartCard
            id="season-chart-readiness"
            title={t('features.dashboards.chartReadyTitle')}
            sub={t('features.dashboards.chartReadyCriteriaSub', { ok: criteria.ok, total: criteria.total })}
          >
            {/* Vòng cố định 110px (shrink-0), cột tiêu chí min-w-0 flex-1 nên luôn
                nằm trong thẻ; track trong BarRows co theo bề ngang còn lại. */}
            <div className="flex w-full items-center gap-[18px]">
              <PercentRing
                percent={readinessPercent}
                label={t('features.dashboards.ringReady')}
                size={110}
                ariaLabel={t('features.dashboards.chartReadyTitle')}
              />
              <div className="min-w-0 flex-1">
                <BarRows
                  rows={criteria.rows}
                  max={1}
                  trackWidth={150}
                  trackHeight={13}
                  valueWidth={56}
                  ariaLabel={t('features.dashboards.chartReadyTitle')}
                />
              </div>
            </div>
          </ChartCard>

          <ChartCard
            id="season-chart-people"
            title={t('features.dashboards.chartPeopleByCommunityTitle')}
            sub={t('features.dashboards.chartPeopleByCommunitySubCount', {
              n: communities.length,
              defaultValue: '{{n}} cộng đoàn tham gia mùa',
            })}
          >
            <BarRows
              rows={peopleRows}
              trackWidth={150}
              trackHeight={13}
              valueWidth={56}
              emptyLabel={t('common.empty')}
              ariaLabel={t('features.dashboards.chartPeopleByCommunityTitle')}
            />
          </ChartCard>
        </div>

        <SectionLabel note={t('features.dashboards.sectionSupplyNote')}>
          {t('features.dashboards.sectionSupply')}
        </SectionLabel>
        <div className="grid w-full gap-[14px] xl:grid-cols-2">
          <ChartCard
            id="season-chart-materials"
            title={t('features.dashboards.chartAreaMaterialsTitle')}
            sub={t('features.dashboards.chartAreaMaterialsSub')}
            legend={[
              { label: t('features.dashboards.chartAreaMaterialsLegendEnough'), color: '#1B6B45' },
              { label: t('features.dashboards.chartAreaMaterialsLegendShort'), color: '#E9B949' },
            ]}
          >
            <BarRows
              rows={areaMaterialRows}
              trackWidth={150}
              trackHeight={13}
              valueWidth={56}
              emptyLabel={materialsReport.isPending ? t('common.loading') : t('common.empty')}
              ariaLabel={t('features.dashboards.chartAreaMaterialsTitle')}
            />
          </ChartCard>

          <ChartCard
            id="season-chart-budget"
            title={t('features.dashboards.chartBudgetTitle')}
            sub={
              budget > 0
                ? t('features.dashboards.chartBudgetAllocated', {
                    value: formatVnd(budget),
                    defaultValue: '{{value}} đã phân bổ',
                  })
                : t('features.dashboards.chartBudgetEmpty')
            }
          >
            <PercentRing
              percent={budgetPercent}
              label={t('features.dashboards.chartSpent')}
              size={112}
              stacked
              ariaLabel={t('features.dashboards.chartBudgetTitle')}
              legend={
                budget > 0
                  ? [
                      { label: t('features.dashboards.chartSpent'), value: formatVnd(spent), tone: 'dark' as const },
                      {
                        label: t('features.dashboards.chartRemaining'),
                        value: formatVnd(Math.max(0, budget - spent)),
                        tone: 'light' as const,
                      },
                    ]
                  : undefined
              }
            />
          </ChartCard>
        </div>

        <SectionLabel note={t('features.dashboards.sectionActivityNote')}>
          {t('features.dashboards.sectionActivity')}
        </SectionLabel>
        <div className="grid w-full gap-[14px] xl:grid-cols-2">
          <ChartCard
            id="season-chart-tasks"
            title={t('features.dashboards.chartTasksByAreaTitle')}
            sub={t('features.dashboards.chartTasksByAreaSub')}
            legend={[
              { label: t('features.dashboards.chartTasksLegendDone'), color: '#1B6B45' },
              { label: t('features.dashboards.chartTasksLegendOpen'), color: '#E9B949' },
            ]}
          >
            <StackedColumns
              data={tasksByArea}
              foot={tasksFoot}
              emptyLabel={dashboardPending ? t('common.loading') : t('common.empty')}
              ariaLabel={t('features.dashboards.chartTasksByAreaTitle')}
            />
          </ChartCard>

          <NoApiCard
            id="season-chart-activity"
            title={t('features.dashboards.chartActivityTitle')}
            sub={t('features.dashboards.chartActivitySub')}
            message={t('features.dashboards.noApiSeries')}
            hint={t('features.dashboards.noApiSeriesHint')}
          />
        </div>
      </div>
    </div>
  )
}
