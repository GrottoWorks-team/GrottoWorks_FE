// Tổng quan trưởng khu (route /leader, index route).
// Một leader CÓ THỂ lãnh nhiều khu → danh sách khu lấy thật từ useScopedAreas()
// (lọc leaderId + mùa đang chọn), nhiều khu thì hiện select (`?area=`).
// Số liệu khu đang chọn: GET /api/v1/dashboards/work-area?workAreaId= (Reporting).
// Bố cục/màu/cỡ chữ theo bản thiết kế Pen "Khu — Dashboard Khu".
import { useTranslation } from 'react-i18next'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowUpRight, ListChecks, MapPin, Users } from 'lucide-react'
import { PageHeader } from '@/components/shared/PageHeader'
import { EmptyState } from '@/components/shared/EmptyState'
import { cn } from '@/lib/utils'
import { useDashboardData, useWorkAreaDashboard } from './api'
import type { WorkArea } from '@/types'

const CARD =
  'w-full overflow-hidden rounded-[16px] border border-[#E3EAE0] bg-white shadow-[0px_1px_2px_#06281B0A]'
const RULE = 'h-px w-full bg-[#ECF1E9]'
const TH = 'font-mono text-[9px] font-semibold uppercase tracking-[1px] text-[#8C9F94]'
const SELECT_CLS =
  'h-[38px] max-w-56 rounded-[11px] border border-[#DBE5D6] bg-white px-3 text-[12px] font-semibold text-[#2C463A] focus-visible:outline-none focus-visible:border-[#0A5C36]'

// Trạng thái khu vực (BE: PLANNING | ACTIVE | COMPLETED | CANCELLED…).
const STATUS_PILL: Record<string, string> = {
  PLANNING: 'border-[#EDD9A6] bg-[#FCF3DE] text-[#9A6A0C]',
  ACTIVE: 'border-[#CBE3D2] bg-[#E9F4EC] text-[#1B6B45]',
  IN_PROGRESS: 'border-[#CBE3D2] bg-[#E9F4EC] text-[#1B6B45]',
  COMPLETED: 'border-[#DDE8D6] bg-[#EDF4EA] text-[#3F7F5B]',
  CANCELLED: 'border-[#EFCFC7] bg-[#FBEDEA] text-[#A33F37]',
}
const STATUS_DOT: Record<string, string> = {
  PLANNING: 'bg-[#C98A12]',
  ACTIVE: 'bg-[#12805A]',
  IN_PROGRESS: 'bg-[#12805A]',
  COMPLETED: 'bg-[#3F7F5B]',
  CANCELLED: 'bg-[#A33F37]',
}

export default function LeaderOverview() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const { areas, coverage, userNameById, isPending } = useDashboardData()

  const requestedAreaId = searchParams.get('area')
  const area = areas.find((a) => a.id === requestedAreaId) ?? areas[0] ?? null
  const { data: workAreaDashboard } = useWorkAreaDashboard(area?.id)
  const workAreaSummary = workAreaDashboard?.summary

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

  const areaStatusLabel = (status: string) => {
    const key = `status.${status}`
    const label = t(key)
    return label === key ? status : label
  }

  const stats = [
    {
      key: 'total',
      icon: MapPin,
      warn: false,
      label: t('features.dashboards.myAreas'),
      value: String(coverage.total),
      hint: area?.name ?? t('features.dashboards.leaderTitleNoArea'),
    },
    {
      key: 'missingOfficer',
      icon: Users,
      warn: coverage.missingMaterialOfficer > 0,
      label: t('features.dashboards.missingMaterialOfficer'),
      value: String(coverage.missingMaterialOfficer),
      hint: coverage.missingMaterialOfficer
        ? t('features.dashboards.missingOfficerHint', { defaultValue: 'Khu chưa có người phụ trách vật tư' })
        : t('features.dashboards.hasOfficerHint', { defaultValue: 'Đã có người phụ trách' }),
    },
    {
      key: 'staffed',
      icon: ListChecks,
      warn: false,
      label: t('features.dashboards.fullyStaffed'),
      value: String(coverage.fullyStaffed),
      hint: t('features.dashboards.fullyStaffedHint', { defaultValue: 'Sẵn sàng thi công' }),
    },
  ]

  const overview = [
    {
      key: 'overdue',
      label: t('features.dashboards.lateTasks'),
      value: String(workAreaSummary?.tasks.overdue ?? 0),
      warn: (workAreaSummary?.tasks.overdue ?? 0) > 0,
    },
    {
      key: 'revision',
      label: t('features.dashboards.revisionTasks'),
      value: String(workAreaSummary?.tasks.revisionRequired ?? 0),
      warn: false,
    },
    {
      key: 'unassigned',
      label: t('features.dashboards.unassignedTasks'),
      value: String(workAreaSummary?.tasks.unassigned ?? 0),
      warn: (workAreaSummary?.tasks.unassigned ?? 0) > 0,
    },
    {
      key: 'hours',
      label: t('features.dashboards.approvedHours'),
      value: String(workAreaSummary?.volunteers.approvedHours ?? 0),
      warn: false,
    },
  ]

  const progress = Math.round(workAreaSummary?.tasks.progressPercent ?? 0)
  const unassigned = workAreaSummary?.tasks.unassigned ?? 0

  return (
    <div>
      <PageHeader
        title={
          area
            ? area.name.startsWith(t('features.areas.namePrefix'))
              ? area.name
              : t('features.dashboards.leaderTitle', { name: area.name })
            : t('features.dashboards.leaderTitleNoArea')
        }
        sub={t('features.dashboards.leaderFinding', {
          unassigned,
          overdue: workAreaSummary?.tasks.overdue ?? 0,
        })}
        actions={
          <>
            {areas.length > 1 && (
              <select
                aria-label={t('features.tasks.area')}
                value={area?.id ?? ''}
                onChange={(e) => selectArea(e.target.value)}
                className={SELECT_CLS}
              >
                {areas.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={() => navigate('/leader/tasks')}
              className="flex h-[38px] items-center gap-[7px] rounded-[11px] border border-[#DBE5D6] bg-white px-3 text-[12px] font-semibold text-[#2C463A] transition-colors hover:bg-[#F4F8F1]"
            >
              {t('features.dashboards.viewTasks', { defaultValue: 'Xem nhiệm vụ' })}
              <ArrowUpRight className="size-[13px] text-[#3F7F5B]" aria-hidden />
            </button>
          </>
        }
      />

      {isPending ? (
        <p className="py-10 text-center font-mono text-xs text-[#8AA298]">{t('common.loading')}</p>
      ) : !area ? (
        <div className={CARD}>
          <EmptyState text={t('features.tasks.noArea')} />
        </div>
      ) : (
        <div className="flex w-full flex-col gap-[16px]">
          <div className="grid w-full gap-[14px] sm:grid-cols-3">
            {stats.map(({ key, icon: Icon, label, value, hint, warn }) => (
              <section
                key={key}
                className="flex w-full flex-col gap-[9px] rounded-[16px] border border-[#E3EAE0] bg-white p-[15px] shadow-[0px_1px_2px_#06281B0A]"
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span
                    className={cn(
                      'grid size-[26px] shrink-0 place-items-center rounded-[8px]',
                      warn ? 'bg-[#F7F4E7]' : 'bg-[#EDF4EA]',
                    )}
                  >
                    <Icon className={cn('size-[13px]', warn ? 'text-[#A8830F]' : 'text-[#3F7F5B]')} aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1 text-right font-mono text-[8.5px] font-semibold uppercase leading-[13px] tracking-[1px] text-[#97AB9E]">
                    {label}
                  </span>
                </div>
                <span className="font-mono text-[28px] font-extrabold leading-none tracking-[-1px] text-[#0B2E1F]">
                  {value}
                </span>
                <span className="w-full truncate text-[10.5px] leading-[15px] text-[#8AA298]">{hint}</span>
              </section>
            ))}
          </div>

          <div className="flex w-full flex-col items-start gap-[16px] xl:flex-row">
            <section className={cn(CARD, 'min-w-0 flex-1')}>
              <div className="flex w-full items-center justify-between gap-3 px-4 py-[14px]">
                <span className="text-[9.5px] font-semibold uppercase tracking-[1.1px] text-[#8C9F94]">
                  {t('features.dashboards.priorityTitle')}
                </span>
                <span
                  className={cn(
                    'flex w-fit items-center rounded-full px-[9px] py-1 text-[10px] font-bold',
                    unassigned > 0 ? 'bg-[#F7F4E7] text-[#9A6A0C]' : 'bg-[#F1F6EE] text-[#4F7A61]',
                  )}
                >
                  {t('features.dashboards.taskCount', { defaultValue: '{{count}} nhiệm vụ', count: unassigned })}
                </span>
              </div>
              <div className={RULE} />
              <div className="flex w-full items-center gap-3 bg-[#F7F9F5] px-4 py-[10px]">
                <span className={cn(TH, 'min-w-0 flex-1')}>{t('features.tasks.area')}</span>
                <span className={cn(TH, 'w-[150px] shrink-0')}>{t('common.status')}</span>
                <span className={cn(TH, 'w-[180px] shrink-0')}>{t('features.areas.officer')}</span>
              </div>

              <ul className="flex w-full flex-col">
                {areas.map((row: WorkArea) => (
                  <li
                    key={row.id}
                    className="flex w-full items-center gap-3 border-b border-[#F0F4EC] px-4 py-[12px] last:border-0"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-[10px]">
                      <span className="grid size-7 shrink-0 place-items-center rounded-[9px] border border-[#DDE8D6] bg-[#EDF4EA]">
                        <MapPin className="size-[13px] text-[#3F7F5B]" aria-hidden />
                      </span>
                      <button
                        type="button"
                        onClick={() => selectArea(row.id)}
                        className="min-w-0 flex-1 truncate text-left text-[12px] font-bold text-[#0B2E1F] hover:text-[#0A5C36]"
                      >
                        {row.name}
                      </button>
                    </div>
                    <span className="w-[150px] shrink-0">
                      <span
                        className={cn(
                          'inline-flex items-center gap-[5px] rounded-full border px-[9px] py-1 text-[10px] font-semibold',
                          STATUS_PILL[row.status] ?? 'border-[#E4EAE0] bg-[#F3F6F1] text-[#6B8175]',
                        )}
                      >
                        <span className={cn('size-[5px] rounded-full', STATUS_DOT[row.status] ?? 'bg-[#A3B4A9]')} />
                        {areaStatusLabel(row.status)}
                      </span>
                    </span>
                    <span className="w-[180px] shrink-0 truncate text-[11px] text-[#5C7468]">
                      {(row.officerId && userNameById.get(row.officerId)) ||
                        t('features.dashboards.noOfficer', { defaultValue: 'Chưa có trưởng nhóm vật tư' })}
                    </span>
                  </li>
                ))}
              </ul>

              <div className="flex w-full items-center justify-between border-t border-[#ECF1E9] px-4 py-[11px]">
                <span className="text-[10.5px] text-[#96AAA0]">
                  {t('features.dashboards.priorityFoot', { defaultValue: 'Việc chưa phân công cho tình nguyện viên nào' })}
                </span>
              </div>
            </section>

            <div className="flex w-full shrink-0 flex-col gap-[16px] xl:w-[300px]">
              <section className={CARD}>
                <div className="px-4 py-[14px]">
                  <span className="font-mono text-[9px] font-semibold uppercase tracking-[1.1px] text-[#8C9F94]">
                    {t('features.dashboards.workAreaProgress')}
                  </span>
                </div>
                <div className={RULE} />
                <div className="flex w-full flex-col gap-[6px] px-4 pb-1 pt-3">
                  <div className="flex w-full items-center justify-between">
                    <span className="text-[10.5px] text-[#6B8175]">{t('features.dashboards.taskDone')}</span>
                    <span className="font-mono text-[10.5px] font-bold text-[#9A6A0C]">
                      {workAreaSummary?.tasks.completed ?? 0}/{workAreaSummary?.tasks.total ?? 0} · {progress}%
                    </span>
                  </div>
                  <div className="relative h-[5px] w-full overflow-hidden rounded-[3px] bg-[#EEF3EB]">
                    <div
                      className="absolute left-0 top-0 h-[5px] rounded-[3px] bg-[#C98A12]"
                      style={{ width: `${progress > 0 ? Math.max(progress, 2) : 0}%` }}
                    />
                  </div>
                </div>
                <div className="flex w-full flex-col px-4 pb-3 pt-1">
                  {overview.map((row) => (
                    <div
                      key={row.key}
                      className="flex w-full items-center justify-between gap-2 border-b border-[#F0F4EC] py-[9px] last:border-0"
                    >
                      <span className="text-[10.5px] text-[#6B8175]">{row.label}</span>
                      <span
                        className={cn(
                          'font-mono text-[10.5px] font-bold',
                          row.warn ? 'text-[#A65A12]' : 'text-[#0B2E1F]',
                        )}
                      >
                        {row.value}
                      </span>
                    </div>
                  ))}
                </div>
              </section>

              <section className="relative flex w-full flex-col gap-[8px] overflow-hidden rounded-[14px] bg-[#0A5C36] p-[13px_14px]">
                <div className="absolute left-[180px] top-[-80px] size-[200px] rounded-full bg-[#E9B9492E] blur-[25px]" />
                <span className="relative z-[1] w-fit font-mono text-[9px] font-bold tracking-[1.1px] text-[#F2D07A]">
                  {t('features.dashboards.nextUpHead', { defaultValue: 'Việc cần làm trước' })}
                </span>
                <p className="relative z-[2] w-full text-[10.5px] leading-[16px] text-[#A9D7BF]">
                  {t('features.dashboards.nextUpBody', {
                    defaultValue: 'Phân công {{count}} nhiệm vụ đang trống người để khu kịp tiến độ.',
                    count: unassigned,
                  })}
                </p>
              </section>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
