// Danh sách nhiệm vụ. Mount ở các route:
// - /leader/tasks: leader thấy việc các khu mình lãnh (nhiều khu → select khu),
//   committee/parish thấy tất cả (route committee tương lai).
// - /community/areas/:id/tasks: read-only (ẩn tạo/sửa/xoá), khoá theo :id.
// Bố cục/màu/cỡ chữ theo bản thiết kế Pen "Khu — Nhiệm Vụ".
import { useMemo, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ArrowUpRight, ListChecks, Pencil, Plus, RefreshCw, Search, Wrench } from 'lucide-react'
import { PageHeader } from '@/components/shared/PageHeader'
import { EmptyState } from '@/components/shared/EmptyState'
import { buttonBase, buttonSizes, buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { useScopedAreas } from '@/features/areas/api'
import { useSeasonLocked } from '@/features/season/season-context'
import { useAuth } from '@/lib/auth'
import { viDate } from '@/lib/format'
import { useTasks } from '../api'
import { SELECT_CLS, TaskFormDialog } from './TaskFormDialog'
import { TaskDesignPanel } from '../components/TaskDesignPanel'
import type { Task } from '@/types'

const CARD =
  'w-full overflow-hidden rounded-[16px] border border-[#E3EAE0] bg-white shadow-[0px_1px_2px_#06281B0A]'
const RULE = 'h-px w-full bg-[#ECF1E9]'
const TH =
  'whitespace-nowrap font-mono text-[9px] font-semibold uppercase tracking-[1px] text-[#8C9F94]'

// Pen chỉ vẽ 5 tab; thêm REVISE vì việc bị trả lại cần lọc riêng (leader phải sửa gấp).
const TABS = ['ALL', 'TODO', 'DOING', 'REVIEW', 'DONE', 'REVISE'] as const
type Tab = (typeof TABS)[number]

const PILL: Record<string, string> = {
  TODO: 'border-[#E4EAE0] bg-[#F3F6F1] text-[#6B8175]',
  READY: 'border-[#DDE8D6] bg-[#EDF4EA] text-[#3F7F5B]',
  DOING: 'border-[#EDD9A6] bg-[#FCF3DE] text-[#9A6A0C]',
  REVIEW: 'border-[#EDD9A6] bg-[#FCF3DE] text-[#9A6A0C]',
  DONE: 'border-[#CBE3D2] bg-[#E9F4EC] text-[#1B6B45]',
  REVISE: 'border-[#EFCFC7] bg-[#FBEDEA] text-[#A33F37]',
  CANCELLED: 'border-[#EFCFC7] bg-[#FBEDEA] text-[#A33F37]',
}
const DOT: Record<string, string> = {
  READY: 'bg-[#3F7F5B]',
  DOING: 'bg-[#C98A12]',
  REVIEW: 'bg-[#C98A12]',
  DONE: 'bg-[#12805A]',
  REVISE: 'bg-[#A33F37]',
  CANCELLED: 'bg-[#A33F37]',
}

export default function TaskListPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const { id: areaParam } = useParams()
  const { user } = useAuth()

  const readOnly = pathname.startsWith('/community/') || pathname.startsWith('/parish/')
  // 05/12/2026: mùa đã chốt/lưu trữ → BE chặn tạo/sửa nhiệm vụ (SEASON_CLOSED).
  const seasonLocked = useSeasonLocked()
  const canWrite = !readOnly && !seasonLocked
  const prefix = pathname.startsWith('/community') ? '/community' : '/leader'

  const { data: areas = [] } = useScopedAreas()

  // Khu của leader: 1 khu → cố định; nhiều khu → select (default khu đầu).
  const myAreas = areas.filter((a) => a.leaderId === user?.id)
  const [selectedArea, setSelectedArea] = useState('')
  const leaderAreaId =
    myAreas.length === 1 ? myAreas[0].id : myAreas.length > 1 ? selectedArea || myAreas[0].id : ''
  const areaId = (readOnly ? areaParam : undefined) ?? (leaderAreaId || undefined)

  const { data: allTasks = [], isPending, refetch } = useTasks(areaId)
  const tasks = allTasks

  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Task | null>(null)
  const [tab, setTab] = useState<Tab>('ALL')
  const [query, setQuery] = useState('')

  const areaName = (id: string) => areas.find((a) => a.id === id)?.name ?? '—'

  const stats = useMemo(() => {
    const total = tasks.length
    const doing = tasks.filter((x) => x.status === 'DOING').length
    const revise = tasks.filter((x) => x.status === 'REVISE').length
    const done = tasks.filter((x) => x.status === 'DONE').length
    return { total, doing, revise, done }
  }, [tasks])

  const rows = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return tasks.filter((task) => {
      if (tab !== 'ALL' && task.status !== tab) return false
      return !needle || task.title.toLowerCase().includes(needle)
    })
  }, [tasks, tab, query])

  const statusLabel = (status: string) => {
    const key = `status.${status}`
    const label = t(key)
    return label === key ? status : label
  }

  const statCards = [
    { key: 'total', icon: ListChecks, label: t('features.tasks.statTotal'), value: stats.total, hint: t('features.tasks.statTotalHint'), warn: false },
    { key: 'doing', icon: ArrowUpRight, label: t('features.tasks.statDoing'), value: stats.doing, hint: t('features.tasks.statDoingHint'), warn: false },
    { key: 'revise', icon: Wrench, label: t('features.tasks.statRevise'), value: stats.revise, hint: t('features.tasks.statReviseHint'), warn: stats.revise > 0 },
    { key: 'done', icon: ListChecks, label: t('features.tasks.statDone'), value: stats.done, hint: t('features.tasks.statDoneHint'), warn: false },
  ]

  const openCreate = () => {
    setEditing(null)
    setFormOpen(true)
  }

  const openEdit = (task: Task) => {
    setEditing(task)
    setFormOpen(true)
  }

  return (
    <div>
      <PageHeader
        title={t('features.tasks.title')}
        sub={`${t('features.tasks.listFinding', { total: stats.total, doing: stats.doing, revise: stats.revise })}${
          areaId ? ` — ${areaName(areaId)}` : ''
        }`}
        actions={
          <>
            {!readOnly && myAreas.length > 1 && (
              <select
                aria-label={t('features.tasks.area')}
                className={cn(SELECT_CLS, 'h-[38px] rounded-[11px]')}
                value={leaderAreaId}
                onChange={(e) => setSelectedArea(e.target.value)}
              >
                {myAreas.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            )}
            {canWrite && (
              <button
                type="button"
                onClick={openCreate}
                className="flex h-[38px] items-center gap-[7px] rounded-[11px] bg-[#0A5C36] px-3 text-[12px] font-bold text-white shadow-[0px_6px_14px_#0A5C362E] transition-colors hover:bg-[#0D7344]"
              >
                <Plus className="size-[14px]" aria-hidden />
                {t('features.tasks.create')}
              </button>
            )}
          </>
        }
      />

      {isPending ? (
        <p className="py-10 text-center font-mono text-xs text-[#8AA298]">{t('common.loading')}</p>
      ) : user?.role === 'LEADER' && myAreas.length === 0 ? (
        <div className={CARD}>
          <EmptyState
            text={t('features.tasks.noArea')}
            action={
              <a
                href="mailto:committee@grottoworks.vn"
                className={cn(buttonBase, buttonVariants.default, buttonSizes.default)}
              >
                {t('features.tasks.contactCommittee')}
              </a>
            }
          />
        </div>
      ) : (
        <div className="flex w-full flex-col gap-[16px]">
          {areaId && (
            <TaskDesignPanel
              workAreaId={areaId}
              builderHref={`${prefix}/areas/${areaId}/builder`}
              readOnly={readOnly}
            />
          )}

          <div className="grid w-full gap-[14px] sm:grid-cols-2 xl:grid-cols-4">
            {statCards.map(({ key, icon: Icon, label, value, hint, warn }) => (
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

          <section id="task-list-card" className={CARD}>
            <div className="flex w-full flex-col items-stretch justify-between gap-3 px-4 py-[14px] lg:flex-row lg:items-center">
              <div className="flex h-9 w-full max-w-[260px] items-center gap-[9px] rounded-[10px] border border-[#E7EEE3] bg-[#F7F9F5] px-[11px]">
                <Search className="size-[14px] shrink-0 text-[#9AAE9F]" aria-hidden />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t('features.tasks.searchName')}
                  aria-label={t('features.tasks.searchName')}
                  className="min-w-0 flex-1 bg-transparent text-[11.5px] text-[#0B2E1F] outline-none placeholder:text-[#9AAE9F]"
                />
              </div>
              <div className="flex w-fit flex-wrap items-center gap-1 rounded-[10px] bg-[#EAF0E6] p-[3px]">
                {TABS.map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setTab(item)}
                    aria-pressed={tab === item}
                    className={cn(
                      'flex h-[28px] items-center rounded-[8px] px-[10px] text-[11px] transition-colors',
                      tab === item
                        ? 'bg-white font-bold text-[#0A5C36] shadow-[0px_1px_3px_#06281B1A]'
                        : 'font-medium text-[#7C9287] hover:text-[#0B2E1F]',
                    )}
                  >
                    {item === 'ALL' ? t('features.tasks.tabAll') : statusLabel(item)}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => void refetch()}
                  aria-label={t('common.refresh', { defaultValue: 'Làm mới' })}
                  className="ml-1 grid size-7 place-items-center rounded-[8px] text-[#7C9287] transition-colors hover:bg-white/70 hover:text-[#0A5C36]"
                >
                  <RefreshCw className="size-[12px]" aria-hidden />
                </button>
              </div>
            </div>
            <div className={RULE} />
            <div className="flex w-full items-center gap-3 bg-[#F7F9F5] px-4 py-[10px]">
              <span className={cn(TH, 'min-w-0 flex-1')}>{t('features.tasks.name')}</span>
              <span className={cn(TH, 'min-w-0 flex-1')}>{t('features.tasks.area')}</span>
              <span className={cn(TH, 'w-[120px] shrink-0')}>{t('features.tasks.dueDate')}</span>
              <span className={cn(TH, 'w-[110px] shrink-0 text-right')}>{t('features.tasks.volunteerNeededCol')}</span>
              <span className={cn(TH, 'w-[130px] shrink-0')}>{t('common.status')}</span>
              <span className={cn(TH, 'w-[100px] shrink-0 text-right')}>{t('common.actions')}</span>
            </div>

            {rows.length === 0 ? (
              <div className="flex flex-col items-center gap-[9px] px-4 py-10 text-center">
                <ListChecks className="size-6 text-[#C2D0C4]" aria-hidden />
                <span className="text-[12px] font-semibold text-[#7C9287]">
                  {tasks.length ? t('features.tasks.empty') : t('features.tasks.empty')}
                </span>
                {!readOnly && !seasonLocked && tasks.length === 0 && (
                  <button
                    type="button"
                    onClick={openCreate}
                    className="flex h-[30px] items-center gap-[6px] rounded-[9px] bg-[#0A5C36] px-3 text-[10.5px] font-bold text-white"
                  >
                    <Plus className="size-[11px]" aria-hidden />
                    {t('features.tasks.create')}
                  </button>
                )}
              </div>
            ) : (
              <ul className="flex w-full flex-col">
                {rows.map((task) => (
                  <li
                    key={task.id}
                    className="flex w-full items-center gap-3 border-b border-[#F0F4EC] px-4 py-[11px] transition-colors last:border-0 hover:bg-[#FAFCF8]"
                  >
                    <button
                      type="button"
                      onClick={() => navigate(`${prefix}/tasks/${task.id}`)}
                      className="flex min-w-0 flex-1 flex-col gap-[2px] text-left"
                    >
                      <span className="w-full truncate text-[12px] font-bold text-[#0B2E1F]">{task.title}</span>
                      {(task.taskType === 'PURCHASE' ||
                        task.taskType === 'CORRECTIVE' ||
                        task.taskType === 'DISMANTLE') && (
                        <span className="w-full truncate text-[10px] text-[#9AAE9F]">
                          {t(
                            task.taskType === 'PURCHASE'
                              ? 'features.tasks.typePurchase'
                              : task.taskType === 'CORRECTIVE'
                                ? 'features.tasks.typeCorrective'
                                : 'features.tasks.typeDismantle',
                          )}
                        </span>
                      )}
                    </button>
                    <span className="min-w-0 flex-1 truncate text-[11px] text-[#5C7468]">{areaName(task.areaId)}</span>
                    <span className="w-[120px] shrink-0 font-mono text-[10px] text-[#5C7468]">{viDate(task.dueDate)}</span>
                    <span className="w-[110px] shrink-0 text-right font-mono text-[11px] font-bold text-[#0B2E1F]">
                      {task.volunteersNeeded}
                    </span>
                    <span className="w-[130px] shrink-0">
                      <span
                        className={cn(
                          'inline-flex items-center gap-[5px] whitespace-nowrap rounded-full border px-[9px] py-1 text-[10px] font-semibold',
                          PILL[task.status] ?? 'border-[#E4EAE0] bg-[#F3F6F1] text-[#6B8175]',
                        )}
                      >
                        <span className={cn('size-[5px] rounded-full', DOT[task.status] ?? 'bg-[#A3B4A9]')} />
                        {statusLabel(task.status)}
                      </span>
                    </span>
                    <span className="flex w-[100px] shrink-0 items-center justify-end gap-1">
                      {canWrite && task.backendStatus === 'OPEN' && (
                        <button
                          type="button"
                          onClick={() => openEdit(task)}
                          aria-label={t('common.edit')}
                          className="grid size-6 place-items-center rounded-[7px] text-[#5C7468] transition-colors hover:bg-[#EDF4EA] hover:text-[#0A5C36]"
                        >
                          <Pencil className="size-[12px]" aria-hidden />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => navigate(`${prefix}/tasks/${task.id}`)}
                        className="whitespace-nowrap text-[10.5px] font-bold text-[#0A5C36] hover:underline"
                      >
                        {t('features.tasks.detailLink')}
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
            )}

            <div className="flex w-full items-center justify-between border-t border-[#ECF1E9] px-4 py-[11px]">
              <span className="text-[10.5px] text-[#96AAA0]">
                {t('features.tasks.listFoot', { count: tasks.length })}
              </span>
              <span className="font-mono text-[10px] text-[#96AAA0]">
                {rows.length}/{tasks.length}
              </span>
            </div>
          </section>
        </div>
      )}

      {formOpen && (
        <TaskFormDialog task={editing} fixedAreaId={areaId} onClose={() => setFormOpen(false)} />
      )}
    </div>
  )
}
