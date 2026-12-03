// Duyệt đăng ký tình nguyện viên (route /leader/regs).
//
// BE TaskExecution chỉ trả đăng ký THEO TỪNG task:
//   GET  /api/v1/work-areas/{areaId}/tasks        → việc của khu mình lãnh
//   GET  /api/v1/tasks/{taskId}/applications      → đơn đăng ký của việc đó
//   POST /api/v1/task-applications/{id}/approve|reject   (kèm If-Match version)
// Trang gom đơn của mọi khu mình phụ trách trong mùa đang chọn.
// Bố cục/màu/cỡ chữ theo bản thiết kế Pen "Khu — Duyệt Đăng Ký TNV".
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useQueries } from '@tanstack/react-query'
import { Check, Inbox, X } from 'lucide-react'
import { PageHeader } from '@/components/shared/PageHeader'
import { useToast } from '@/components/ui/toast'
import { api, apiPaged, ApiError } from '@/lib/api'
import { viDateTime } from '@/lib/format'
import { cn } from '@/lib/utils'
import { useDashboardData } from '@/features/dashboards/api'
import { useUsers } from '@/features/users/api'
import {
  mapTaskDtoToTask,
  useApproveApplication,
  useRejectApplication,
  type TaskApplicationDto,
  type TaskDto,
} from '@/features/tasks/api'

interface ApplicationRow extends TaskApplicationDto {
  taskName: string
}

const CARD =
  'w-full overflow-hidden rounded-[16px] border border-[#E3EAE0] bg-white shadow-[0px_1px_2px_#06281B0A]'
const RULE = 'h-px w-full bg-[#ECF1E9]'
const TH = 'font-mono text-[9px] font-semibold uppercase tracking-[1px] text-[#8C9F94]'

const STATUS_PILL: Record<string, string> = {
  PENDING: 'border-[#EDD9A6] bg-[#FCF3DE] text-[#9A6A0C]',
  APPROVED: 'border-[#CBE3D2] bg-[#E9F4EC] text-[#1B6B45]',
  REJECTED: 'border-[#EFCFC7] bg-[#FBEDEA] text-[#A33F37]',
  CANCELLED: 'border-[#E4EAE0] bg-[#F3F6F1] text-[#6B8175]',
}

export default function RegsApprovalPage() {
  const { t } = useTranslation()
  const toast = useToast()
  const { areas } = useDashboardData()
  const { data: users = [] } = useUsers({ withSkills: false })
  const approve = useApproveApplication()
  const reject = useRejectApplication()

  const taskQueries = useQueries({
    queries: areas.map((area) => ({
      queryKey: ['tasks', 'area', area.id],
      queryFn: async () => {
        const res = await api<{ data?: TaskDto[]; items?: TaskDto[] } | TaskDto[]>(
          `/api/v1/work-areas/${area.id}/tasks?size=100`,
        )
        const list = Array.isArray(res) ? res : (res.data ?? res.items ?? [])
        return list.map(mapTaskDtoToTask)
      },
    })),
  })

  const tasks = taskQueries.flatMap((query) => query.data ?? [])

  // 03/12/2026: BE cho duyệt đơn khi task OPEN hoặc WORK/CORRECTIVE đang NOT_STARTED/IN_PROGRESS
  // (WorkTask.EnsureRecruitmentAllowed) → lấy đơn cho mọi task chưa kết thúc, không chỉ OPEN.
  const recruitingTasks = tasks.filter(
    (task) =>
      task.backendStatus === 'OPEN' ||
      task.backendStatus === 'NOT_STARTED' ||
      task.backendStatus === 'IN_PROGRESS',
  )

  const applicationQueries = useQueries({
    queries: recruitingTasks.map((task) => ({
      queryKey: ['tasks', 'applications', task.id],
      queryFn: async () => {
        const res = await apiPaged<TaskApplicationDto>(`/api/v1/tasks/${task.id}/applications?size=100`)
        return res.data.map((application) => ({ ...application, taskName: task.title }))
      },
    })),
  })

  const userNameById = useMemo(() => new Map(users.map((u) => [u.id, u.name])), [users])

  const [tab, setTab] = useState<'PENDING' | 'REVIEWED'>('PENDING')

  const allRows = applicationQueries
    .flatMap((query) => query.data ?? [])
    .sort((a, b) => (b.requestedAt ?? '').localeCompare(a.requestedAt ?? ''))
  const pendingCount = allRows.filter((row) => row.status === 'PENDING').length
  const rows = allRows.filter((row) => (tab === 'PENDING' ? row.status === 'PENDING' : row.status !== 'PENDING'))

  const isLoading = taskQueries.some((query) => query.isPending)

  const review = async (row: ApplicationRow, approveIt: boolean) => {
    try {
      if (approveIt) {
        await approve.mutateAsync({ applicationId: row.id, taskId: row.taskId, version: row.version })
        toast(t('features.volunteers.regApproved'))
      } else {
        await reject.mutateAsync({
          applicationId: row.id,
          taskId: row.taskId,
          version: row.version,
          reason: t('features.volunteers.regRejectReason'),
        })
        toast(t('features.volunteers.regRejected'))
      }
    } catch (error) {
      toast(error instanceof ApiError ? error.message : t('common.error'), 'alert')
    }
  }

  const statusLabel = (status: string) => {
    const key = `status.${status}`
    const label = t(key)
    return label === key ? status : label
  }

  return (
    <div>
      <PageHeader title={t('features.volunteers.regsTitle')} sub={t('features.volunteers.regsSubLeader')} />

      <section id="e2e-card" className={CARD}>
        <div className="flex w-full flex-wrap items-center justify-between gap-3 px-4 py-[14px]">
          <span className="text-[9.5px] font-semibold uppercase tracking-[1.1px] text-[#8C9F94]">
            {t('features.volunteers.regsHead')}
          </span>
          <div className="flex w-fit items-center gap-2">
            <div className="flex items-center gap-1 rounded-[10px] bg-[#EAF0E6] p-[3px]">
              {(
                [
                  { key: 'PENDING', label: t('features.timesheets.statusPending') },
                  { key: 'REVIEWED', label: t('features.timesheets.statusApproved') },
                ] as const
              ).map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setTab(item.key)}
                  aria-pressed={tab === item.key}
                  className={cn(
                    'flex h-[26px] items-center rounded-[8px] px-[10px] text-[11px] transition-colors',
                    tab === item.key
                      ? 'bg-white font-bold text-[#0A5C36] shadow-[0px_1px_3px_#06281B1A]'
                      : 'font-medium text-[#7C9287] hover:text-[#0B2E1F]',
                  )}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <span className="flex w-fit items-center rounded-full bg-[#F7F4E7] px-[9px] py-1 text-[10px] font-bold text-[#9A6A0C]">
              {t('features.volunteers.regsCount', { count: pendingCount })}
            </span>
          </div>
        </div>
        <div className={RULE} />
        <div className="flex w-full items-center gap-3 bg-[#F7F9F5] px-4 py-[10px]">
          <span className={cn(TH, 'min-w-0 flex-1')}>{t('features.tasks.title')}</span>
          <span className={cn(TH, 'min-w-0 flex-1')}>{t('features.tasks.volunteer')}</span>
          <span className={cn(TH, 'w-[160px] shrink-0')}>{t('features.volunteers.requestedAt')}</span>
          <span className={cn(TH, 'w-[120px] shrink-0')}>{t('common.status')}</span>
          <span className={cn(TH, 'w-[80px] shrink-0 text-right')}>{t('common.actions')}</span>
        </div>

        {isLoading ? (
          <p className="py-10 text-center font-mono text-xs text-[#8AA298]">{t('common.loading')}</p>
        ) : rows.length === 0 ? (
          <div className="flex flex-col items-center gap-[9px] px-4 py-12 text-center">
            <Inbox className="size-6 text-[#C2D0C4]" aria-hidden />
            <span className="text-[12px] font-semibold text-[#7C9287]">
              {allRows.length === 0 ? t('features.volunteers.regsEmptyTitle') : t('features.timesheets.emptyByStatus')}
            </span>
            {allRows.length === 0 && (
              <span className="w-[340px] max-w-full text-[10px] leading-[15px] text-[#A3B4A9]">
                {t('features.volunteers.regsEmptyHint')}
              </span>
            )}
          </div>
        ) : (
          <ul className="flex w-full flex-col">
            {rows.map((row) => (
              <li
                key={row.id}
                className="flex w-full items-center gap-3 border-b border-[#F0F4EC] px-4 py-[11px] last:border-0"
              >
                <div className="flex min-w-0 flex-1 flex-col gap-[2px]">
                  <span className="w-full truncate text-[12px] font-bold text-[#0B2E1F]">{row.taskName}</span>
                  <span className="w-full truncate text-[10px] text-[#9AAE9F]">{viDateTime(row.requestedAt)}</span>
                </div>
                <span className="min-w-0 flex-1 truncate text-[11px] text-[#5C7468]">
                  {userNameById.get(row.volunteerId) ?? row.volunteerId.slice(0, 8)}
                </span>
                <span className="w-[160px] shrink-0 font-mono text-[10px] text-[#5C7468]">
                  {row.requestedAt ? viDateTime(row.requestedAt) : '—'}
                </span>
                <span className="w-[120px] shrink-0">
                  <span
                    className={cn(
                      'inline-flex items-center rounded-full border px-[9px] py-1 text-[10px] font-semibold',
                      STATUS_PILL[row.status] ?? 'border-[#E4EAE0] bg-[#F3F6F1] text-[#6B8175]',
                    )}
                  >
                    {statusLabel(row.status)}
                  </span>
                </span>
                <span className="flex w-[80px] shrink-0 items-center justify-end gap-[6px]">
                  {row.status === 'PENDING' ? (
                    <>
                      <button
                        type="button"
                        disabled={approve.isPending}
                        onClick={() => review(row, true)}
                        aria-label={t('features.volunteers.approve')}
                        title={t('features.volunteers.approve')}
                        className="grid size-6 place-items-center rounded-[7px] bg-[#0A5C36] text-white transition-colors hover:bg-[#0D7344] disabled:opacity-50"
                      >
                        <Check className="size-[12px]" aria-hidden />
                      </button>
                      <button
                        type="button"
                        disabled={reject.isPending}
                        onClick={() => review(row, false)}
                        aria-label={t('features.volunteers.reject')}
                        title={t('features.volunteers.reject')}
                        className="grid size-6 place-items-center rounded-[7px] border border-[#EFCFC7] bg-[#FBEDEA] text-[#A33F37] transition-colors hover:bg-[#F7DDD8] disabled:opacity-50"
                      >
                        <X className="size-[12px]" aria-hidden />
                      </button>
                    </>
                  ) : (
                    <span className="text-[10.5px] text-[#A3B4A9]">—</span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}

        <div className="flex w-full items-center justify-between border-t border-[#ECF1E9] px-4 py-[11px]">
          <span className="text-[10.5px] text-[#96AAA0]">
            {t('features.volunteers.regsFoot', { count: rows.length })}
          </span>
        </div>
      </section>
    </div>
  )
}
