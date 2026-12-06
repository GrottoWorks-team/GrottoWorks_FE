// Tổng quan trưởng khu (route /leader, index route) — frame Pen "Khu — Dashboard Khu (có Chart)".
// Bố cục đúng 3 hàng của frame:
//   KPI Strip 6 → [SỨC KHỎE KHU & NHÂN LỰC] Row Health(2)
//              → [NHIỆM VỤ & GIỜ CÔNG]        Row Work(2)
//              → [VẬT TƯ & VIỆC CẦN LÀM]      Row Alerts(3)
// Nguồn số (API thật):
//   GET /dashboards/work-area?workAreaId=  → summary (tasks, materials, volunteers, readiness)
//   GET /reports/materials?seasonId&workAreaId= → từng dòng vật tư của khu
//   GET /work-areas/{id}/tasks             → danh sách nhiệm vụ (tiến độ từng việc)
// Chart "Giờ công theo ngày" chưa có nguồn → thẻ "chưa có API", không vẽ số ước lượng.
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowUpRight, ClipboardList, Clock, ListChecks, MapPin, TriangleAlert, Users } from 'lucide-react'
import { PageHeader } from '@/components/shared/PageHeader'
import { EmptyState } from '@/components/shared/EmptyState'
import { useSeasonContext } from '@/features/season/season-context'
import { useOperationalReport } from '@/features/reports/api'
import { useTasks } from '@/features/tasks/api'
import { formatQuantity } from '@/lib/format'
import { useDashboardData, useWorkAreaDashboard } from './api'
import {
  BarRows,
  ChartCard,
  KpiStrip,
  MiniList,
  NoApiCard,
  PercentRing,
  SectionLabel,
  StockBars,
  type MiniRow,
  type RowDatum,
} from './components/Charts'

const SELECT_CLS =
  'h-[38px] max-w-56 rounded-[11px] border border-[#DBE5D6] bg-white px-3 text-[12px] font-semibold text-[#2C463A] focus-visible:outline-none focus-visible:border-[#0A5C36]'

/** Nhãn trạng thái nhiệm vụ → % hoàn thành (chỉ 2 mức có thật trong BE). */
const TASK_DOT: Record<string, string> = {
  DONE: '#12805A',
  COMPLETED: '#12805A',
  REVIEW: '#E9B949',
  SUBMITTED: '#E9B949',
  REVISE: '#A33F37',
  REVISION_REQUIRED: '#A33F37',
  CANCELLED: '#C9DCC9',
}

export default function LeaderOverview() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const { seasonId } = useSeasonContext()
  const { areas, coverage, userNameById, isPending, communityNameById } = useDashboardData({ withCommunities: true })

  const requestedAreaId = searchParams.get('area')
  const area = areas.find((a) => a.id === requestedAreaId) ?? areas[0] ?? null
  const { data: workAreaDashboard, isPending: dashboardPending } = useWorkAreaDashboard(area?.id)
  const summary = workAreaDashboard?.summary

  // Từng dòng vật tư của khu — /reports/materials cho phép role LEADER.
  const materialsReport = useOperationalReport('materials', seasonId, area?.id)
  // Danh sách nhiệm vụ thật của khu — nguồn của thẻ "Tiến độ theo nhiệm vụ".
  const { data: tasks = [] } = useTasks(area?.id)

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

  const statusLabel = (status: string) => {
    const key = `status.${status}`
    const label = t(key)
    return label === key ? status : label
  }

  // ── Tiến độ khu: ring % + 3 dòng đối chiếu có thật ─────────────────────────
  const doneTasks = summary?.tasks.completed ?? 0
  const totalTasks = summary?.tasks.total ?? 0
  const progressRows: RowDatum[] = summary
    ? [
        {
          label: t('features.dashboards.rowTasksDone'),
          value: doneTasks,
          display: `${doneTasks}/${totalTasks}`,
          tone: 'accent',
        },
        {
          label: t('features.dashboards.rowTasksUnassigned'),
          value: summary.tasks.unassigned,
          display: `${summary.tasks.unassigned}/${totalTasks}`,
          tone: 'gold',
        },
        {
          label: t('features.dashboards.kpiHours'),
          value: summary.volunteers.approvedHours,
          display: String(summary.volunteers.approvedHours),
        },
      ]
    : []

  // ── Nhân lực trong khu: VolunteerSummaryDto (assigned / withApprovedHours) ──
  const peopleRows: RowDatum[] = summary
    ? [
        {
          label: t('features.dashboards.chartManpowerVolunteer'),
          sub: t('features.dashboards.chartManpowerRunning', {
            n: summary.volunteers.withApprovedHours,
            defaultValue: '{{n}} đang chạy',
          }),
          value: summary.volunteers.assigned,
          display: String(summary.volunteers.assigned),
          tone: 'accent',
        },
        {
          label: t('features.dashboards.chartManpowerActive'),
          sub: t('features.dashboards.chartManpowerParticipation', {
            n: Math.round(summary.volunteers.participationPercent),
            defaultValue: '{{n}}% tham gia',
          }),
          value: summary.volunteers.withApprovedHours,
          display: String(summary.volunteers.withApprovedHours),
        },
      ]
    : []

  // ── Nhiệm vụ theo trạng thái: ring % + legend 3 dòng ───────────────────────
  const completionPercent = totalTasks ? (doneTasks / totalTasks) * 100 : 0
  const openTasks = Math.max(0, totalTasks - doneTasks)

  // ── Vật tư của khu: required vs confirmedAvailable từng dòng ───────────────
  const stockRows = useMemo(
    () =>
      (materialsReport.data?.rows ?? []).map((row) => ({
        label: String(row.material ?? row.materialCode ?? '—'),
        unit: row.unit ? String(row.unit) : null,
        available: Number(row.confirmedAvailable ?? 0) || 0,
        required: Number(row.required ?? 0) || 0,
      })),
    [materialsReport.data],
  )

  // ── Việc cần làm: suy thẳng từ dữ liệu thiếu, không bịa việc ───────────────
  const todoRows: MiniRow[] = useMemo(() => {
    const rows: MiniRow[] = []
    const shortLines = (materialsReport.data?.rows ?? []).filter(
      (row) => (Number(row.shortage ?? 0) || 0) > 0,
    )
    if (shortLines.length > 0) {
      rows.push({
        title: t('features.dashboards.todoShortage'),
        sub: shortLines
          .slice(0, 3)
          .map((row) => `${String(row.material ?? '—')} ${formatQuantity(Number(row.shortage ?? 0) || 0, undefined, 0)}`)
          .join(' · '),
        dot: '#A33F37',
      })
    }
    if ((summary?.tasks.unassigned ?? 0) > 0) {
      rows.push({
        title: t('features.dashboards.todoUnassignedTask'),
        sub: t('features.dashboards.todoUnassignedSub', {
          n: summary?.tasks.unassigned ?? 0,
          defaultValue: '{{n}} nhiệm vụ chưa có người',
        }),
        dot: '#E9B949',
      })
    }
    if ((summary?.tasks.overdue ?? 0) > 0) {
      rows.push({
        title: t('features.dashboards.kpiOverdue'),
        sub: t('features.dashboards.todoOverdueSub', {
          n: summary?.tasks.overdue ?? 0,
          defaultValue: '{{n}} việc quá hạn',
        }),
        dot: '#A33F37',
      })
    }
    if ((summary?.readiness.ready ?? 0) === 0) {
      rows.push({
        title: t('features.dashboards.todoNotReady'),
        sub: t('features.dashboards.todoNotReadySub', {
          defaultValue: 'Chưa có phiếu checklist nào được xác nhận',
        }),
        dot: '#C98A12',
      })
    }
    if (!area?.officerId) {
      rows.push({
        title: t('features.dashboards.todoMissingOfficer'),
        sub: t('features.dashboards.todoMissingOfficerSub', {
          defaultValue: 'Khu chưa được gán trưởng nhóm vật tư',
        }),
        dot: '#C98A12',
      })
    }
    return rows
  }, [area, materialsReport.data, summary, t])

  // ── Tiến độ theo nhiệm vụ: mỗi việc một dòng, trạng thái thật của BE ───────
  const taskRows: MiniRow[] = useMemo(
    () =>
      tasks.slice(0, 8).map((task) => ({
        title: task.title,
        sub: t('features.dashboards.taskRowSub', {
          due: task.dueDate ? task.dueDate.slice(0, 10) : '—',
          people: task.assignees.length,
          defaultValue: 'Hạn {{due}} · {{people}} người nhận',
        }),
        dot: TASK_DOT[task.backendStatus ?? task.status] ?? '#C9DCC9',
      })),
    [tasks, t],
  )

  // ── Dải KPI 6 thẻ ─────────────────────────────────────────────────────────
  const checklistReady = (summary?.readiness.ready ?? 0) > 0
  const kpis = [
    {
      label: t('features.dashboards.kpiTasks'),
      value: String(totalTasks),
      hint: t('features.dashboards.kpiCompletedCount', { done: doneTasks }),
      icon: <ClipboardList />,
    },
    {
      label: t('features.dashboards.kpiUnassigned'),
      value: String(summary?.tasks.unassigned ?? 0),
      hint: t('features.dashboards.kpiNeedPerson'),
      tone: (summary?.tasks.unassigned ?? 0) > 0 ? ('warn' as const) : undefined,
      icon: <Users />,
    },
    {
      label: t('features.dashboards.kpiOverdue'),
      value: String(summary?.tasks.overdue ?? 0),
      hint: (summary?.tasks.overdue ?? 0) > 0 ? t('features.dashboards.kpiNeedHandle') : t('features.dashboards.kpiOnTrack'),
      tone: (summary?.tasks.overdue ?? 0) > 0 ? ('danger' as const) : undefined,
      icon: <TriangleAlert />,
    },
    {
      label: t('features.dashboards.kpiHours'),
      value: String(summary?.volunteers.approvedHours ?? 0),
      hint: t('features.dashboards.kpiApprovedHours'),
      icon: <Clock />,
    },
    {
      label: t('features.dashboards.kpiVolunteers'),
      value: String(summary?.volunteers.assigned ?? 0),
      hint: t('features.dashboards.kpiActiveVolunteers', { n: summary?.volunteers.withApprovedHours ?? 0 }),
      icon: <Users />,
    },
    {
      label: t('features.dashboards.kpiChecklist'),
      value: checklistReady ? '100%' : '0%',
      hint: checklistReady ? t('features.dashboards.kpiChecklistDone') : t('features.dashboards.kpiChecklistEmpty'),
      tone: checklistReady ? undefined : ('warn' as const),
      icon: <ListChecks />,
    },
  ]

  if (isPending) {
    return (
      <div>
        <PageHeader title={t('features.dashboards.leaderTitleNoArea')} />
        <p className="py-10 text-center font-mono text-xs text-[#8AA298]">{t('common.loading')}</p>
      </div>
    )
  }

  if (!area) {
    return (
      <div>
        <PageHeader title={t('features.dashboards.leaderTitleNoArea')} sub={t('features.dashboards.leaderSub')} />
        <div className="rounded-[16px] border border-[#E3EAE0] bg-white">
          <EmptyState text={t('features.tasks.noArea')} />
        </div>
      </div>
    )
  }

  return (
    <div>
      <PageHeader
        title={area.name}
        sub={[
          // 03/12/2026: khu vực được giao cho cộng đoàn nào — trước đây leader chỉ thấy tên khu.
          communityNameById.get(area.communityId ?? '')
            ? t('features.dashboards.communityLabel', {
                name: communityNameById.get(area.communityId ?? ''),
                defaultValue: 'Cộng đoàn {{name}}',
              })
            : null,
          t('features.dashboards.leaderFinding', {
            unassigned: summary?.tasks.unassigned ?? 0,
            overdue: summary?.tasks.overdue ?? 0,
            defaultValue: '{{unassigned}} việc chưa ai làm · {{overdue}} việc quá hạn',
          }),
        ]
          .filter(Boolean)
          .join(' · ')}
        actions={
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
              onClick={() => navigate('/leader/tasks')}
              className="flex h-[36px] items-center gap-[7px] rounded-[11px] border border-[#DBE5D6] bg-white px-3 text-[11.5px] font-semibold text-[#2C463A] transition-colors hover:bg-[#F4F8F1]"
            >
              {t('features.dashboards.viewTasks', { defaultValue: 'Xem nhiệm vụ' })}
              <ArrowUpRight className="size-[13px] text-[#3F7F5B]" aria-hidden />
            </button>
            <button
              type="button"
              onClick={() => navigate('/leader/volunteers')}
              className="flex h-[36px] items-center gap-[7px] rounded-[11px] bg-[#0A5C36] px-3 text-[11.5px] font-bold text-white transition-colors hover:bg-[#0D7344]"
            >
              <Users className="size-[13px] text-[#F2D07A]" aria-hidden />
              {t('features.dashboards.inviteVolunteers', { defaultValue: 'Mời tình nguyện viên' })}
            </button>
          </>
        }
      />

      <div className="flex w-full flex-col gap-[16px]">
        <KpiStrip items={kpis} />

        <SectionLabel note={t('features.dashboards.sectionHealthAreaNote')}>
          {t('features.dashboards.sectionHealthArea')}
        </SectionLabel>
        <div className="grid w-full gap-[14px] xl:grid-cols-2">
          <ChartCard
            id="area-chart-progress"
            title={t('features.dashboards.chartAreaProgressTitle')}
            sub={t('features.dashboards.chartAreaProgressSub')}
            legend={[
              { label: t('features.dashboards.chartTasksLegendDone'), color: '#1B6B45' },
              { label: t('features.dashboards.chartTasksLegendOpen'), color: '#E9B949' },
            ]}
          >
            {/* Vòng cố định 110px (shrink-0), cột chỉ số min-w-0 flex-1 nên luôn nằm
                trong thẻ; track trong BarRows co theo bề ngang còn lại. */}
            <div className="flex w-full items-center gap-[16px]">
              <PercentRing
                percent={completionPercent}
                label={t('features.dashboards.ringDone')}
                size={110}
                ariaLabel={t('features.dashboards.chartAreaProgressTitle')}
              />
              <div className="min-w-0 flex-1">
                <BarRows
                  rows={progressRows}
                  max={Math.max(1, totalTasks, summary?.volunteers.approvedHours ?? 0)}
                  trackWidth={150}
                  trackHeight={13}
                  valueWidth={56}
                  emptyLabel={dashboardPending ? t('common.loading') : t('common.empty')}
                  ariaLabel={t('features.dashboards.chartAreaProgressTitle')}
                />
              </div>
            </div>
          </ChartCard>

          <ChartCard
            id="area-chart-people"
            title={t('features.dashboards.chartVolunteersTitle')}
            sub={t('features.dashboards.chartManpowerSub')}
          >
            <BarRows
              rows={peopleRows}
              trackWidth={150}
              trackHeight={13}
              valueWidth={56}
              emptyLabel={dashboardPending ? t('common.loading') : t('common.empty')}
              ariaLabel={t('features.dashboards.chartVolunteersTitle')}
            />
          </ChartCard>
        </div>

        <SectionLabel note={t('features.dashboards.sectionWorkNote')}>
          {t('features.dashboards.sectionWork')}
        </SectionLabel>
        <div className="grid w-full gap-[14px] xl:grid-cols-2">
          <ChartCard
            id="area-chart-task-status"
            title={t('features.dashboards.chartTaskStatusTitle')}
            sub={t('features.dashboards.chartTaskStatusInArea', {
              n: totalTasks,
              defaultValue: '{{n}} nhiệm vụ trong khu',
            })}
          >
            <div className="flex w-full items-center gap-[14px]">
              <PercentRing
                percent={completionPercent}
                label={t('features.dashboards.ringDone')}
                size={104}
                ariaLabel={t('features.dashboards.chartTaskStatusTitle')}
                legend={[
                  { label: t('status.COMPLETED'), value: `${doneTasks}/${totalTasks}`, tone: 'dark' as const },
                  { label: t('status.OPEN'), value: `${openTasks}/${totalTasks}`, tone: 'gold' as const },
                  {
                    label: t('features.dashboards.kpiOverdue'),
                    value: `${summary?.tasks.overdue ?? 0}/${totalTasks}`,
                    tone: 'light' as const,
                  },
                ]}
              />
            </div>
          </ChartCard>

          <NoApiCard
            id="area-chart-hours"
            title={t('features.dashboards.chartHoursTitle')}
            sub={t('features.dashboards.chartHoursSub')}
            message={t('features.dashboards.noApiSeries')}
            hint={t('features.dashboards.noApiSeriesHint')}
          />
        </div>

        <SectionLabel note={t('features.dashboards.sectionAlertsNote')}>
          {t('features.dashboards.sectionAlerts')}
        </SectionLabel>
        <div className="grid w-full gap-[14px] xl:grid-cols-3">
          <ChartCard
            id="area-chart-materials"
            title={t('features.dashboards.chartAreaStockTitle')}
            sub={t('features.dashboards.chartAreaStockSub', {
              n: stockRows.length,
              shortage: stockRows.filter((row) => row.required > 0 && row.available < row.required).length,
              defaultValue: '{{n}} mặt hàng · {{shortage}} thiếu hụt',
            })}
          >
            <StockBars
              rows={stockRows}
              emptyLabel={materialsReport.isPending ? t('common.loading') : t('common.empty')}
              ariaLabel={t('features.dashboards.chartAreaStockTitle')}
              enoughLabel={t('features.dashboards.chartEnoughShort')}
              shortLabel={(missing) => t('features.dashboards.chartShortLabel', { n: missing })}
            />
          </ChartCard>

          <ChartCard
            id="area-chart-todo"
            title={t('features.dashboards.chartTodoTitle')}
            sub={t('features.dashboards.chartTodoSub', { n: todoRows.length })}
          >
            <MiniList
              rows={todoRows}
              emptyLabel={t('features.dashboards.chartTodoEmpty')}
              ariaLabel={t('features.dashboards.chartTodoTitle')}
            />
          </ChartCard>

          <ChartCard
            id="area-chart-task-progress"
            title={t('features.dashboards.chartTaskProgressTitle')}
            sub={t('features.dashboards.chartTaskProgressSub')}
          >
            <MiniList
              rows={taskRows}
              emptyLabel={t('common.empty')}
              ariaLabel={t('features.dashboards.chartTaskProgressTitle')}
            />
          </ChartCard>
        </div>

        <p className="text-[10px] leading-[15px] text-[#A3B4A9]">
          {t('features.dashboards.leaderScopeFoot', {
            areas: coverage.total,
            people: userNameById.size,
            defaultValue: 'Khu vực phụ trách: {{areas}} · tài khoản trong giáo xứ: {{people}}',
          })}
          {' · '}
          <MapPin className="inline size-[11px] align-[-1px] text-[#7C9287]" aria-hidden /> {statusLabel(area.status)}
        </p>
      </div>
    </div>
  )
}
