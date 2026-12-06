// Chi tiết việc (LEADER, route /leader/tasks/:id): 2 cột — trái info panel
// (mọi field + materials chips + StatusTag) + timeline (submittedNotes +
// status hiện tại); phải assignee chips và thao tác trạng thái.
// Mount dưới /community/* → read-only (không nút thao tác).
//
// PHẠM VI API THẬT: task có đủ vòng đời (ready → progress/submit → duyệt hoàn thành)
// và phân công TNV (assign / accept / decline) — xem API-GAP-STATUS-2026-11-04.md §2.2.
// Phần còn thiếu so với nghiệp vụ: §3-A8 (mobile chưa có `assignmentId`).
import { useMemo, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, Calendar, CalendarClock, Check, ClipboardCheck, Clock, Crown, Edit3, HelpCircle, MapPin, Package, Play, Plus, Sparkles, UserPlus, Users, X } from 'lucide-react'
import { PageHeader } from '@/components/shared/PageHeader'
import { EmptyState } from '@/components/shared/EmptyState'
import { StatusTag } from '@/components/shared/StatusTag'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useToast } from '@/components/ui/toast'
import { useAreas } from '@/features/areas/api'
import { useMaterials } from '@/features/materials/api'
import {
  DEFAULT_TASK_SKILL_LEVEL,
  getTaskEvidenceUrl,
  useApproveApplication,
  useApproveTask,
  useAssignVolunteer,
  useClearTaskTeamLeader,
  useSetTaskTeamLeader,
  useCancelTask,
  useRejectApplication,
  useReplaceCompletionCriteria,
  useReplaceTaskMaterials,
  useReplaceTaskSkills,
  useRequestTaskRevision,
  useSkillsCatalog,
  useStartTask,
  useTask,
  useTaskApplications,
  useTaskAssignments,
  useMarkAssignmentNoShow,
  useTaskProgress,
  useTaskReviewPackage,
  useTaskStartEligibility,
  useVolunteerMatches,
  type TaskApplicationDto,
} from '../api'
import { useUsers } from '@/features/users/api'
import { useAllocations } from '@/features/allocations/api'
import { useAuth } from '@/lib/auth'
import { cn } from '@/lib/utils'
import { ApiError } from '@/lib/api'
import { viDate, viDateTime } from '@/lib/format'
import { TaskDesignPanel } from '../components/TaskDesignPanel'
import { TaskMaterialReportDialog } from '../components/TaskMaterialReportDialog'
import { useTaskMaterialReports } from '@/features/materialReports/api'
import { useSeasonLocked } from '@/features/season/season-context'

const TEXTAREA_CLS =
  'mt-1 w-full rounded-md border border-border bg-card px-3 py-2 text-sm text-foreground transition-colors focus-visible:outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30'

/** Một điều kiện bắt đầu việc: ✓ đạt màu xanh, ✗ chưa đạt màu cảnh báo, “?” khi chưa xác định được. */
function StartConditionRow({ ok, label, unknown }: { ok: boolean; label: string; unknown?: boolean }) {
  const Icon = unknown ? HelpCircle : ok ? Check : X
  return (
    <p className={cn('flex items-start gap-1.5 text-[11px]', ok ? 'text-status-ok' : 'text-status-warn')}>
      <Icon className="mt-px size-3 shrink-0" aria-hidden />
      <span>{label}</span>
    </p>
  )
}

export default function TaskDetailPage() {
  const { t } = useTranslation()
  const toast = useToast()
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const { user } = useAuth()
  // 05/12/2026: mùa đã chốt/lưu trữ → BE chặn thao tác planning; riêng báo cáo vật tư vẫn phải nộp được.
  const writeLocked = useSeasonLocked()
  const readOnly = pathname.startsWith('/community/')

  const { data: task, isPending } = useTask(id)
  const { data: areas = [] } = useAreas()
  const { data: materials = [] } = useMaterials(task?.areaId)

  // BE chỉ cho LEADER phụ trách khu vực đọc/sửa dữ liệu của task
  // (TaskScopeAccess.GetWorkAreaForLeaderWriteAsync → 403 WORK_AREA_ACCESS_DENIED).
  const area = areas.find((a) => a.id === task?.areaId)
  const isAreaLeader = user?.role === 'LEADER' && area?.leaderId === user.id
  const canReadAreaData = user?.role !== 'LEADER' || isAreaLeader

  // 26/11/2026: bắt đầu việc (OPEN/NOT_STARTED → IN_PROGRESS) — BE POST /tasks/{id}/start.
  const startTask = useStartTask()
  // 12/11/2026: điều kiện bắt đầu việc (giờ bắt đầu / đủ thành viên / đủ vật tư đã cấp).
  const {
    data: startEligibility,
    isPending: eligibilityPending,
    isError: eligibilityError,
    refetch: refetchEligibility,
  } = useTaskStartEligibility(task?.id ?? '')
  const replaceCriteria = useReplaceCompletionCriteria()
  const replaceSkills = useReplaceTaskSkills()
  const approveTask = useApproveTask()
  const requestRevision = useRequestTaskRevision()
  const { data: progress = [], isPending: progressPending } = useTaskProgress(
    task?.id,
    canReadAreaData,
  )
  const { data: reviewPackage } = useTaskReviewPackage(
    task?.id,
    !readOnly && task?.backendStatus === 'SUBMITTED',
  )
  const { data: assignments = [], isPending: assignmentsPending } = useTaskAssignments(
    task?.id,
    canReadAreaData,
  )
  // Đơn đăng ký của TNV: `GET /tasks/{id}/assignments` đã lọc bỏ application PENDING
  // (chỉ giữ direct/support hoặc đã duyệt) nên phải đọc riêng endpoint applications.
  const { data: applications = [], isPending: applicationsPending } = useTaskApplications(
    task?.id,
    !readOnly && isAreaLeader,
  )
  const approveApplication = useApproveApplication()
  const rejectApplication = useRejectApplication()
  const pendingApplications = applications.filter((row) => row.status === 'PENDING')
  const reviewedApplications = applications.filter((row) => row.status !== 'PENDING')
  // Vật tư MO đã cấp cho việc này (`GET /material-allocations?taskId=…`).
  const { data: taskAllocations = [] } = useAllocations(
    task ? { taskId: task.id } : undefined,
    Boolean(task?.id),
  )
  const assignVolunteer = useAssignVolunteer()
  const { data: materialReports = [] } = useTaskMaterialReports(task?.id)
  const [materialReportOpen, setMaterialReportOpen] = useState(false)
  const markNoShow = useMarkAssignmentNoShow()
  const [noShowTarget, setNoShowTarget] = useState<{ id: string; version: number; name: string } | null>(null)
  const [noShowReason, setNoShowReason] = useState('')
  const setTeamLeader = useSetTaskTeamLeader()
  const clearTeamLeader = useClearTaskTeamLeader()
  const cancelTask = useCancelTask()
  const replaceMaterials = useReplaceTaskMaterials()
  const { data: users = [] } = useUsers({ withSkills: false })
  const userNameById = useMemo(() => new Map(users.map((u) => [u.id, u.name])), [users])
  // 26/11/2026: task PURCHASE giao cho user giáo xứ (BE `PARISH` = web `COMMUNITY`) làm người mua;
  // trưởng ban vật tư là người ghi nhận lần mua sau đó.
  const isPurchaseTask = task?.taskType === 'PURCHASE'
  const buyerCandidates = useMemo(() => users.filter((user) => user.role === 'COMMUNITY' && !user.locked), [users])

  // Trưởng nhóm nhiệm vụ: chỉ assignment đã ACCEPTED/IN_PROGRESS mới chọn được
  // (BE `TaskTeamLeaderEligibility`). Task COMPLETED/CANCELLED không đổi được.
  const leaderAssignment = assignments.find((a) => a.id === task?.teamLeaderAssignmentId)
  const eligibleForLeader = assignments.filter((a) =>
    ['ACCEPTED', 'IN_PROGRESS'].includes(String(a.status).toUpperCase()),
  )
  const leaderEditable =
    !readOnly &&
    !writeLocked &&
    isAreaLeader &&
    task?.backendStatus !== 'COMPLETED' &&
    task?.backendStatus !== 'CANCELLED'
  const { data: skillsCatalog = [] } = useSkillsCatalog()
  const [editingCriteria, setEditingCriteria] = useState(false)
  const [assignOpen, setAssignOpen] = useState(false)
  const [assignVolunteerId, setAssignVolunteerId] = useState('')
  const [assignNote, setAssignNote] = useState('')
  const [leaderSelect, setLeaderSelect] = useState('')
  const [cancelOpen, setCancelOpen] = useState(false)
  const [cancelReason, setCancelReason] = useState('')
  const [materialsOpen, setMaterialsOpen] = useState(false)
  const [materialRows, setMaterialRows] = useState<Array<{ materialId: string; quantity: string }>>([
    { materialId: '', quantity: '1' },
  ])
  const [revisionOpen, setRevisionOpen] = useState(false)
  // 26/11/2026: 'release' = phát hành việc (OPEN→NOT_STARTED), 'start' = bắt đầu việc (→IN_PROGRESS).
  const [releaseConfirm, setReleaseConfirm] = useState<'start' | null>(null)
  const { data: volunteerMatches = [] } = useVolunteerMatches(
    task?.id,
    assignOpen && !readOnly && isAreaLeader && !isPurchaseTask,
  )
  const [revisionReason, setRevisionReason] = useState('')
  // 03/12/2026: chỉ số các tiêu chí chưa đạt khi yêu cầu sửa.
  const [unmetCriteria, setUnmetCriteria] = useState<number[]>([])
  const [rejectTarget, setRejectTarget] = useState<TaskApplicationDto | null>(null)
  const [rejectReason, setRejectReason] = useState('')
  const [criteriaValue, setCriteriaValue] = useState('')
  const [editingSkills, setEditingSkills] = useState(false)
  const [selectedSkills, setSelectedSkills] = useState<string[]>([]);

  const run = async (fn: () => Promise<unknown>, msg: string) => {
    try {
      await fn()
      toast(msg)
    } catch (error) {
      toast(error instanceof ApiError ? error.message : t('common.error'), 'alert')
    }
  }

  if (isPending) return <p className="lbl-mono">{t('common.loading')}</p>
  if (!task) {
    return (
      <div>
        <PageHeader title={t('features.tasks.title')} actions={
          <button
            type="button"
            onClick={() => navigate('/leader/tasks')}
            className="flex h-[38px] items-center gap-[7px] rounded-[11px] border border-[#DBE5D6] bg-white px-3 text-[12px] font-semibold text-[#2C463A] transition-colors hover:bg-[#F4F8F1]"
          >
            <ArrowLeft className="size-[13px] text-[#3F7F5B]" aria-hidden />
            {t('common.back')}
          </button>
        } />
        <EmptyState text={t('features.tasks.notFound')} />
      </div>
    )
  }

  const materialQtyById = new Map(
    (task.materialRequirements ?? []).map((row) => [row.materialId, row.requiredQuantity]),
  )
  const taskMaterials = materials
    .filter((m) => task.materialIds.includes(m.id))
    .map((m) => ({ ...m, requiredQuantity: materialQtyById.get(m.id) }))
  const displayMaterials = taskMaterials
  // 03/12/2026: tiêu chí hoàn thành = danh sách checklist (mỗi dòng là một tiêu chí).
  const criteriaList = (task.submittedNotes ?? '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
  const criteriaMet = task.backendStatus === 'COMPLETED'

  // F-18: điều kiện bắt đầu — đủ / thiếu / đang tải / lỗi. Lỗi KHÔNG được coi là đủ.
  const startBlockers = startEligibility?.blockers ?? []
  const startUnknown = Boolean(eligibilityError) && !startEligibility

  // 03/12/2026: bỏ bước “phát hành việc” — việc OPEN (vừa tạo đã hiện cho TNV) bắt đầu được ngay.
  const beginTask = async () => {
    try {
      const result = await startTask.mutateAsync({ taskId: task.id, version: task.version })
      const warnings = result.warnings ?? []
      if (warnings.length > 0) {
        toast(
          `${t('features.tasks.startedWithWarnings', { name: task.title })} ${warnings
            .map((warning) => t(`errors.${warning.code}`, { defaultValue: warning.detail }))
            .join(' · ')}`,
        )
      } else {
        toast(t('features.tasks.started', { name: task.title }))
      }
    } catch (error) {
      toast(error instanceof Error ? error.message : t('common.error'), 'alert')
    }
  }

  // F-22: nghiệm thu chỉ khi đã có báo cáo tiến độ + minh chứng.
  const reviewProgress = reviewPackage?.progress ?? progress
  const hasMaterialReport = materialReports.some((report) => report.status !== 'REVISION_REQUIRED')
  // 03/12/2026 (P2-10): việc THU DỌN chỉ được nghiệm thu khi đã có báo cáo vật tư (kể cả báo cáo trống).
  const isDismantleTask = task?.taskType === 'DISMANTLE'
  // 03/12/2026: báo cáo vật tư thuộc về TRƯỞNG NHÓM NHIỆM VỤ (do trưởng khu chỉ định);
  // chưa chỉ định ai thì trưởng khu tạo việc tự nộp. Trưởng khu khác chỉ xem nội dung.
  // 06/12/2026 (BUG): trưởng nhóm nhiệm vụ là TNV mà tài khoản TNV bị chặn khỏi web (`RequireRole`),
  // nên nếu CHỈ so với trưởng nhóm thì trưởng khu tạo việc mất card báo cáo + nút “Nộp lại” ngay khi
  // chỉ định trưởng nhóm (MO trả báo cáo về cũng không nộp lại được). BE
  // (`SubmitMaterialReportCommandHandler`: isTaskLeader = Leader && task.CreatedByUserId == user) luôn
  // cho người TẠO việc nộp → FE khớp lại: người tạo việc HOẶC trưởng nhóm được chỉ định.
  const designatedLeaderId = task?.teamLeaderAssignmentId
    ? assignments.find((row) => row.id === task.teamLeaderAssignmentId)?.volunteerId
    : undefined
  const isTaskCreator = Boolean(user?.id && task?.createdByUserId === user.id)
  const isTaskLeader = Boolean(user?.id && (designatedLeaderId === user.id || isTaskCreator))
  const unmetApproval: string[] = []
  if (reviewProgress.length === 0) unmetApproval.push(t('features.tasks.acceptMissingProgress'))
  if (!reviewProgress.some((entry) => (entry.evidence?.length ?? 0) > 0))
    unmetApproval.push(t('features.tasks.acceptMissingEvidence'))
  if (isDismantleTask && !hasMaterialReport)
    unmetApproval.push(t('features.tasks.acceptMissingMaterialReport'))
  // Tổng đã cấp theo vật tư (nhiều phiếu cấp cho cùng một task → cộng dồn).
  const allocatedMaterials = (() => {
    const byMaterial = new Map<
      string,
      { materialId: string; name: string; unit: string; quantity: number; required?: number }
    >()
    for (const allocation of taskAllocations) {
      for (const item of allocation.items) {
        const current = byMaterial.get(item.materialId)
        byMaterial.set(item.materialId, {
          materialId: item.materialId,
          name: item.materialName,
          unit: item.unit,
          quantity: (current?.quantity ?? 0) + item.allocatedQuantity,
          required: materialQtyById.get(item.materialId) ?? current?.required,
        })
      }
    }
    return [...byMaterial.values()]
  })()
  // TaskDto trả `skills`/`materials` dạng GUID → dịch sang tên qua danh mục.
  const displaySkills = (task.skillIds ?? []).length
    ? skillsCatalog.filter((sk) => task.skillIds?.includes(sk.id)).map((sk) => sk.name)
    : task.skills
  // Chỉ sửa được khi task còn OPEN (EnsurePlanningCanBeUpdated).
  const canEditPlanning = !readOnly && !writeLocked && isAreaLeader && task.backendStatus === 'OPEN'

  // Info panel: icon + label + value in clean card.
  const statBox = (Icon: typeof Users, label: string, value: string) => (
    <div className="flex items-center gap-3 rounded-lg border border-border/40 bg-muted/20 p-3">
      <span className="grid size-9 place-items-center rounded-md bg-card text-brand-pine">
        <Icon className="size-4" />
      </span>
      <div>
        <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">{label}</p>
        <p className="tabular text-sm font-bold text-foreground">{value}</p>
      </div>
    </div>
  )

  return (
    <div className="space-y-6">
      <div className="mb-[16px] flex w-full flex-row items-center justify-between gap-[20px]">
        <div className="flex min-w-0 flex-1 flex-col gap-[4px]">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="flex w-fit items-center gap-[5px] font-mono text-[9px] font-semibold uppercase tracking-[1.1px] text-[#8C9F94] transition-colors hover:text-[#0A5C36]"
          >
            <ArrowLeft className="size-[10px]" aria-hidden />
            {t('features.tasks.taskListHead')}
          </button>
          <h1 className="truncate text-[24px] font-extrabold leading-[28px] tracking-[-0.6px] text-[#0B2E1F]">
            {task.title}
          </h1>
          <p className="text-[11.5px] leading-[17px] text-[#7C9287]">
            {t('features.tasks.taskSub', {
              area: area?.name ?? '—',
              due: viDate(task.dueDate),
              type:
                task.taskType === 'PURCHASE'
                  ? t('features.tasks.typePurchase')
                  : task.taskType === 'CORRECTIVE'
                    ? t('features.tasks.typeCorrective')
                    : t('features.tasks.taskTypeWork', { defaultValue: 'Việc trong khu' }),
            })}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-[8px]">
          <StatusTag status={task.status} scope="task" />
          {canEditPlanning && (
            <button
              type="button"
              onClick={() => navigate('/leader/tasks')}
              className="flex h-[38px] items-center gap-[7px] rounded-[11px] border border-[#DBE5D6] bg-white px-3 text-[12px] font-semibold text-[#2C463A] transition-colors hover:bg-[#F4F8F1]"
            >
              <Edit3 className="size-[13px] text-[#3F7F5B]" aria-hidden />
              {t('common.edit')}
            </button>
          )}
        </div>
      </div>

      <div id="e2e-card" className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Trái: info + timeline. */}
        <div className="space-y-6 lg:col-span-2">
          <Card className="overflow-hidden p-0">
            <div className="px-4 py-[14px]">
              <span className="font-mono text-[9.5px] font-semibold uppercase tracking-[1.1px] text-[#8C9F94]">
                {t('features.tasks.descHead')}
              </span>
            </div>
            <div className="h-px w-full bg-[#ECF1E9]" />
            <div className="space-y-6 p-4">
            <p className={cn('text-[11px] leading-[18px]', task.description ? 'text-[#2C463A]' : 'text-[#96AAA0]')}>
              {task.description || t('features.tasks.descEmpty')}
            </p>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {statBox(MapPin, t('features.tasks.area'), area?.name ?? '—')}
              {statBox(Clock, t('features.tasks.estimateHours'), `${task.estimateHours} ${t('features.tasks.hours')}`)}
              {statBox(Users, t('features.tasks.volunteersNeeded'), String(task.volunteersNeeded))}
              {statBox(
                CalendarClock,
                t('features.tasks.startDate'),
                task.startAt ? viDateTime(task.startAt) : t('features.tasks.startDateNone'),
              )}
              {statBox(Calendar, t('features.tasks.dueDate'), viDate(task.dueDate))}
            </div>

            <div className="space-y-4 pt-2 border-t border-border/60">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <p className="lbl-mono flex items-center gap-1.5 text-xs font-semibold text-foreground">
                    <Sparkles className="size-3.5 text-brand-gold" />
                    {t('features.tasks.skillsRequiredTitle')}
                  </p>
                  {/* BE chỉ cho LEADER phụ trách khu vực sửa, và chỉ khi task còn OPEN. */}
                  {canEditPlanning && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-6 px-2 text-xs text-brand-pine hover:text-brand-pine hover:bg-brand-pine/10"
                      onClick={() => {
                        // Khởi tạo các skill đã chọn từ task
                        const matchedIds = task.skillIds?.length
                          ? task.skillIds
                          : skillsCatalog
                              .filter((sk) => task.skills.includes(sk.name) || task.skills.includes(sk.code))
                              .map((sk) => sk.id)
                        setSelectedSkills(matchedIds)
                        setEditingSkills(true)
                      }}
                    >
                      <Edit3 className="size-3 mr-1" />
                      {t('common.edit')}
                    </Button>
                  )}
                  {!readOnly && !canEditPlanning && (
                    <span className="text-[11px] text-muted-foreground">
                      {t(isAreaLeader ? 'features.tasks.planningOnlyHint' : 'features.tasks.leaderOnlyHint')}
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {displaySkills.length ? (
                    displaySkills.map((s) => (
                      <span key={s} className="inline-flex items-center gap-1 rounded-full bg-brand-gold/15 px-3 py-1 text-xs font-semibold text-amber-900 dark:text-amber-200">
                        {s}
                      </span>
                    ))
                  ) : (
                    <span className="text-xs text-muted-foreground">—</span>
                  )}
                </div>
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <p className="lbl-mono flex items-center gap-1.5 text-xs font-semibold text-foreground">
                    <Package className="size-3.5 text-brand-pine" />
                    {t('features.tasks.materials')}
                  </p>
                  {/* PUT /tasks/{id}/materials dùng cùng rule quyền + trạng thái OPEN. */}
                  {canEditPlanning && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-6 px-2 text-xs text-brand-pine hover:bg-brand-pine/10 hover:text-brand-pine"
                      onClick={() => {
                        const existing = task.materialRequirements ?? []
                        setMaterialRows(
                          existing.length
                            ? existing.map((row) => ({
                                materialId: row.materialId,
                                quantity: String(row.requiredQuantity),
                              }))
                            : [{ materialId: '', quantity: '1' }],
                        )
                        setMaterialsOpen(true)
                      }}
                    >
                      <Edit3 className="size-3 mr-1" />
                      {t('features.tasks.assignMaterials')}
                    </Button>
                  )}
                  {!readOnly && !canEditPlanning && (
                    <span className="text-[11px] text-muted-foreground">
                      {t(isAreaLeader ? 'features.tasks.planningOnlyHint' : 'features.tasks.leaderOnlyHint')}
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {displayMaterials.length ? (
                    displayMaterials.map((m) => {
                      const allocated = allocatedMaterials.find(
                        (row) => row.materialId === m.id,
                      )?.quantity
                      return (
                        <span key={m.id} className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-2.5 py-1 text-xs font-medium">
                          <span className="size-1.5 rounded-full bg-brand-pine" />
                          {m.name}
                          {typeof m.requiredQuantity === 'number' && m.requiredQuantity > 0 ? (
                            <span className="tabular font-semibold text-brand-pine">×{m.requiredQuantity}</span>
                          ) : null}
                          <span className="text-muted-foreground font-normal">({m.unit})</span>
                          {allocated ? (
                            <span className="tabular text-[11px] font-semibold text-emerald-600">
                              {t('features.tasks.allocatedOf', {
                                allocated,
                                required: m.requiredQuantity ?? 0,
                              })}
                            </span>
                          ) : null}
                        </span>
                      )
                    })
                  ) : allocatedMaterials.length === 0 ? (
                    <span className="text-xs text-muted-foreground">{t('features.tasks.materialNone')}</span>
                  ) : null}
                </div>
                {/* MO đã cấp vật tư cho việc (`GET /material-allocations?taskId=…`). */}
                {allocatedMaterials.length > 0 && (
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-semibold text-muted-foreground">
                      {t('features.tasks.allocatedTitle')}
                    </span>
                    {allocatedMaterials.map((row) => (
                      <span
                        key={row.materialId}
                        className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-300"
                      >
                        {row.name}
                        <span className="tabular">×{row.quantity}</span>
                        <span className="font-normal opacity-75">({row.unit})</span>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
            </div>
          </Card>

          <Card className="p-6">
            <p className="lbl-mono">{t('features.tasks.timeline')}</p>
            <div className="mt-2 space-y-2">
              <div className="flex items-center gap-2">
                <StatusTag status={task.status} scope="task" />
                <span className="text-sm text-muted-foreground">{viDate(task.dueDate)}</span>
              </div>
              {task.submittedNotes && (
                <p className="rounded-card border border-border bg-card p-3 text-sm text-foreground">
                  <span className="lbl-mono mr-2">{t('features.tasks.notes')}</span>
                  {task.submittedNotes}
                </p>
              )}
            </div>
          </Card>

          {/* G5: Khối Tiêu chí hoàn thành (completionCriteria) */}
          <Card className="p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="lbl-mono text-sm font-semibold text-foreground">{t('features.tasks.completionCriteriaTitle')}</p>
                <p className="text-xs text-muted-foreground">{t('features.tasks.completionCriteriaSub')}</p>
              </div>
              {canEditPlanning && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setCriteriaValue(task.submittedNotes || '')
                    setEditingCriteria(true)
                  }}
                >
                  <Edit3 className="size-4 mr-1" />
                  {t('common.edit')}
                </Button>
              )}
            </div>
            {criteriaList.length > 0 ? (
              <ul className="space-y-1.5">
                {criteriaList.map((criterion, index) => (
                  <li
                    key={`${index}-${criterion}`}
                    className="flex items-start gap-2 rounded-md border border-border/60 bg-muted/10 px-3 py-2 text-sm text-foreground"
                  >
                    <span
                      className={cn(
                        'mt-[2px] grid size-4 shrink-0 place-items-center rounded-[5px] border',
                        criteriaMet
                          ? 'border-[#12805A] bg-[#12805A] text-white'
                          : 'border-border bg-white text-transparent',
                      )}
                      aria-hidden
                    >
                      <Check className="size-3" />
                    </span>
                    <span className="min-w-0 flex-1">{criterion}</span>
                    {criteriaMet && (
                      <span className="shrink-0 font-mono text-[9.5px] font-semibold uppercase tracking-[0.6px] text-[#12805A]">
                        {t('features.tasks.criteriaSatisfied', { defaultValue: 'Đạt' })}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground italic">
                {t('features.tasks.completionCriteriaEmpty')}
              </p>
            )}
          </Card>

          {/* Tiến độ & nghiệm thu: GET /tasks/{taskId}/progress */}
          <Card className="p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="lbl-mono text-sm font-semibold text-foreground">
                  {t('features.tasks.progressTitle')}
                </p>
                <p className="text-xs text-muted-foreground">{t('features.tasks.progressSub')}</p>
              </div>
              {reviewPackage && (
                <span className="tabular shrink-0 rounded-full bg-brand-pine/10 px-2.5 py-1 text-xs font-semibold text-brand-pine">
                  {t('features.tasks.approvedHoursValue', { hours: reviewPackage.approvedHours })}
                </span>
              )}
            </div>
            {progressPending ? (
              <p className="text-sm text-muted-foreground">{t('common.loading')}</p>
            ) : progress.length === 0 ? (
              <p className="text-sm text-muted-foreground italic">{t('features.tasks.progressEmpty')}</p>
            ) : (
              <ol className="space-y-3">
                {progress.map((entry) => (
                  <li
                    key={entry.id}
                    className="rounded-md border border-border/60 bg-muted/20 p-3 text-sm"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="tabular font-semibold text-foreground">
                        {entry.percentComplete}%
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {userNameById.get(entry.submittedByUserId) ??
                          entry.submittedByUserId.slice(0, 8)}
                        {' · '}
                        {viDateTime(entry.submittedAt)}
                      </span>
                    </div>
                    {entry.note && (
                      <p className="mt-1 whitespace-pre-wrap text-muted-foreground">{entry.note}</p>
                    )}
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                      {entry.isSubmission && (
                        <span className="rounded-full bg-brand-gold/20 px-2 py-0.5 font-semibold text-amber-900 dark:text-amber-200">
                          {t('features.tasks.progressSubmission')}
                        </span>
                      )}
                      {entry.evidence.map((file) => (
                        <button
                          key={file.fileId}
                          type="button"
                          className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-0.5 font-semibold text-foreground hover:bg-muted/30"
                          onClick={async () => {
                            try {
                              const url = await getTaskEvidenceUrl(task.id, entry.id, file.fileId)
                              window.open(url, '_blank', 'noopener,noreferrer')
                            } catch (error) {
                              toast(
                                error instanceof ApiError ? error.message : t('common.error'),
                                'alert',
                              )
                            }
                          }}
                        >
                          <Package className="size-3" aria-hidden />
                          {file.caption || t('features.tasks.progressEvidenceOne')}
                          {file.uploadedAt ? (
                            <span className="font-normal text-muted-foreground">
                              {' · '}
                              {viDateTime(file.uploadedAt)}
                            </span>
                          ) : null}
                        </button>
                      ))}
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </Card>
        </div>

        {/* Phải: mô hình công trình + phân công tình nguyện viên + thao tác trạng thái. */}
        <div className="space-y-6">
          {task.areaId && (
            <TaskDesignPanel
              workAreaId={task.areaId}
              taskId={task.id}
              builderHref={`/leader/areas/${task.areaId}/builder`}
              readOnly={readOnly}
            />
          )}
          {/* Đơn đăng ký của TNV — duyệt/từ chối ngay trong chi tiết việc. */}
          {!readOnly && isAreaLeader && (
            <Card className="p-6">
              <div className="flex items-center justify-between gap-3">
                <p className="lbl-mono">
                  {t('features.tasks.applicationsTitle')} ({pendingApplications.length})
                </p>
                {reviewedApplications.length > 0 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-6 px-2 text-xs"
                    onClick={() => navigate('/leader/regs')}
                  >
                    <ClipboardCheck className="size-3.5" />
                    {t('features.tasks.applicationsHistory')}
                  </Button>
                )}
              </div>
              {applicationsPending ? (
                <p className="mt-2 text-xs text-muted-foreground">{t('common.loading')}</p>
              ) : pendingApplications.length === 0 ? (
                <p className="mt-2 text-[11px] text-muted-foreground">
                  {t('features.tasks.applicationsEmpty')}
                </p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {pendingApplications.map((application) => (
                    <li
                      key={application.id}
                      className="rounded-md border border-border/60 bg-muted/20 px-3 py-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-semibold text-foreground">
                          {userNameById.get(application.volunteerId) ?? application.volunteerId}
                        </span>
                        {application.requestedAt && (
                          <span className="shrink-0 text-[11px] text-muted-foreground">
                            {viDateTime(application.requestedAt)}
                          </span>
                        )}
                      </div>
                      {application.note && (
                        <p className="mt-1 text-[11px] text-muted-foreground">{application.note}</p>
                      )}
                      <div className="mt-2 flex flex-wrap gap-2">
                        <Button
                          size="sm"
                          disabled={approveApplication.isPending}
                          onClick={() =>
                            run(
                              () =>
                                approveApplication.mutateAsync({
                                  applicationId: application.id,
                                  taskId: task.id,
                                  version: application.version,
                                }),
                              t('features.tasks.applicationApproved', {
                                name: userNameById.get(application.volunteerId) ?? '',
                              }),
                            )
                          }
                        >
                          {t('features.tasks.applicationApprove')}
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setRejectReason('')
                            setRejectTarget(application)
                          }}
                        >
                          {t('features.tasks.applicationReject')}
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )}

          <Card className="p-6">
            <div className="flex items-center justify-between gap-3">
              <p className="lbl-mono">
                {t('features.tasks.assignees')} ({assignments.length}/{task.volunteersNeeded})
              </p>
              {/* BE chỉ nhận phân công khi việc còn OPEN (`TASK_INVALID_STATE`). */}
              {!readOnly && isAreaLeader && task.backendStatus === 'OPEN' && !writeLocked && (
                <Button variant="ghost" size="sm" onClick={() => setAssignOpen(true)}>
                  <UserPlus className="size-4" />
                  {t('features.tasks.assignVolunteer')}
                </Button>
              )}
            </div>
            {assignmentsPending ? (
              <p className="mt-2 text-xs text-muted-foreground">{t('common.loading')}</p>
            ) : assignments.length === 0 ? (
              <p className="mt-2 text-[11px] text-muted-foreground">
                {pendingApplications.length > 0
                  ? t('features.tasks.assignmentsPendingOnly', { n: pendingApplications.length })
                  : t('features.tasks.assignmentsEmpty')}
              </p>
            ) : (
              <ul className="mt-3 space-y-2">
                {assignments.map((assignment) => (
                  <li
                    key={assignment.id}
                    className="flex items-center justify-between gap-2 rounded-md border border-border/60 bg-muted/20 px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="flex items-center gap-1.5 truncate text-sm font-semibold text-foreground">
                        {userNameById.get(assignment.volunteerId) ?? assignment.volunteerId}
                        {assignment.id === task.teamLeaderAssignmentId && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-brand-gold/20 px-1.5 py-0.5 text-[10px] font-bold text-brand-pine">
                            <Crown className="size-3" aria-hidden />
                            {t('features.tasks.teamLeaderBadge')}
                          </span>
                        )}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {t(
                          `features.tasks.assignmentType.${String(assignment.assignmentType).toUpperCase()}`,
                          { defaultValue: assignment.assignmentType },
                        )}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                    <StatusTag status={assignment.status} />
                    {/* P2-2: người đã nhận việc nhưng không đến → trả suất cho người đang chờ. */}
                    {!readOnly &&
                      isAreaLeader &&
                      (assignment.status === 'ACCEPTED' || assignment.status === 'IN_PROGRESS') && (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-destructive"
                          onClick={() => {
                            setNoShowReason('')
                            setNoShowTarget({
                              id: assignment.id,
                              version: assignment.version,
                              name:
                                userNameById.get(assignment.volunteerId) ?? assignment.volunteerId,
                            })
                          }}
                        >
                          {t('features.tasks.markNoShow')}
                        </Button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {/* 02/12/2026: việc đã xong → leader CỦA VIỆC báo cáo vật tư dư; MO nghiệm thu thì hàng dư về lại kho của khu.
              03/12/2026: việc THU DỌN phải báo cáo trước khi nghiệm thu (kể cả báo cáo trống).
              03/12/2026: chỉ leader tạo việc mới nộp báo cáo (BE kiểm tra task.CreatedByUserId). */}
          {!readOnly &&
            isTaskLeader &&
            !hasMaterialReport &&
            (isDismantleTask
              ? task.backendStatus === 'SUBMITTED' || task.backendStatus === 'COMPLETED'
              : task.backendStatus === 'COMPLETED' && taskAllocations.length > 0) && (
              <Card className="p-6">
                <p className="lbl-mono">{t('features.tasks.materialReport.cardTitle')}</p>
                <p className="mt-2 text-sm text-muted-foreground">{t('features.tasks.materialReport.cardHint')}</p>
                {isDismantleTask && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    {t('features.tasks.materialReport.dismantleHint')}
                  </p>
                )}
                <Button className="mt-3" size="sm" onClick={() => setMaterialReportOpen(true)}>
                  {t('features.tasks.materialReport.open')}
                </Button>
              </Card>
            )}

          {/* 03/12/2026: báo cáo đã nộp → leader vẫn xem được trạng thái/nội dung; bị trả lại thì nộp lại tại đây. */}
          {!readOnly && materialReports.length > 0 && (() => {
            const report = materialReports[0]
            return (
              <Card className="p-6">
                <div className="flex items-center justify-between gap-3">
                  <p className="lbl-mono">{t('features.tasks.materialReport.cardTitle')}</p>
                  <StatusTag status={report.status} />
                </div>
                {!isTaskLeader && (
                  <p className="mt-2 text-xs text-muted-foreground">
                    {t('features.tasks.materialReport.leaderOnly', { defaultValue: 'Báo cáo vật tư do trưởng nhóm nhiệm vụ (người được trưởng khu chỉ định) nộp — bạn chỉ xem nội dung.' })}
                  </p>
                )}
                <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <dt className="text-muted-foreground">{t('features.tasks.materialReport.reportedAt')}</dt>
                    <dd className="font-mono text-foreground">{viDateTime(report.reportedAt)}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">{t('features.tasks.materialReport.linesCount', { count: report.items.length })}</dt>
                    <dd className="font-mono text-foreground">{report.items.length}</dd>
                  </div>
                </dl>
                {report.note && (
                  <p className="mt-2 rounded-md bg-muted/40 p-2 text-xs text-foreground">{report.note}</p>
                )}
                {report.items.length > 0 && (
                  <div className="mt-3 overflow-x-auto">
                    <table className="w-full text-left text-[11px]">
                      <thead className="text-muted-foreground">
                        <tr>
                          <th className="py-1 pr-2 font-semibold">{t('features.tasks.materialReport.colMaterial')}</th>
                          <th className="py-1 pr-2 text-right font-semibold">{t('features.tasks.materialReport.colAllocated')}</th>
                          <th className="py-1 pr-2 text-right font-semibold">{t('features.tasks.materialReport.colRemaining')}</th>
                          <th className="py-1 pr-2 text-right font-semibold">{t('features.tasks.materialReport.colDamaged')}</th>
                          <th className="py-1 text-right font-semibold">{t('features.tasks.materialReport.colLost')}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {report.items.map((line) => {
                          const verified = report.status === 'VERIFIED'
                          return (
                            <tr key={line.id} className="border-t border-border/40">
                              <td className="py-1 pr-2">{line.materialName}</td>
                              <td className="py-1 pr-2 text-right font-mono">{line.allocatedQuantity}</td>
                              <td className="py-1 pr-2 text-right font-mono">
                                {verified ? (line.verifiedRemainingQuantity ?? line.reportedRemainingQuantity) : line.reportedRemainingQuantity}
                              </td>
                              <td className="py-1 pr-2 text-right font-mono">
                                {verified ? (line.verifiedDamagedQuantity ?? line.reportedDamagedQuantity) : line.reportedDamagedQuantity}
                              </td>
                              <td className="py-1 text-right font-mono">
                                {verified ? (line.verifiedLostQuantity ?? line.reportedLostQuantity) : line.reportedLostQuantity}
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
                {report.status === 'REVISION_REQUIRED' && isTaskLeader && (
                  <>
                    <p className="mt-2 text-xs font-semibold text-destructive">
                      {t('features.tasks.materialReport.revisionReasonLabel', { reason: report.revisionReason ?? '—' })}
                    </p>
                    <Button className="mt-3" size="sm" onClick={() => setMaterialReportOpen(true)}>
                      {t('features.tasks.materialReport.resubmit')}
                    </Button>
                  </>
                )}
              </Card>
            )
          })()}

          {/* Trưởng nhóm nhiệm vụ: BE `PUT/DELETE /tasks/{id}/team-leader` (LEADER).              Khi đã chỉ định, chỉ assignment này được gửi tiến độ / nộp hoàn thành. */}
          <Card className="p-6">
            <div className="flex items-center justify-between gap-3">
              <p className="lbl-mono">{t('features.tasks.teamLeaderTitle')}</p>
              {leaderAssignment && (
                <span className="inline-flex items-center gap-1 rounded-full bg-brand-gold/20 px-2 py-0.5 text-[10px] font-bold text-brand-pine">
                  <Crown className="size-3" aria-hidden />
                  {t('features.tasks.teamLeaderBadge')}
                </span>
              )}
            </div>
            <p className="mt-2 text-sm font-semibold text-foreground">
              {leaderAssignment
                ? (userNameById.get(leaderAssignment.volunteerId) ?? leaderAssignment.volunteerId)
                : t('features.tasks.teamLeaderNone')}
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              {task.backendStatus === 'COMPLETED' || task.backendStatus === 'CANCELLED'
                ? t('features.tasks.teamLeaderLocked')
                : t('features.tasks.teamLeaderHint')}
            </p>

            {leaderEditable && eligibleForLeader.length > 0 && (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <select
                  aria-label={t('features.tasks.teamLeaderTitle')}
                  className="h-9 rounded-md border border-border bg-card px-2.5 text-xs text-foreground"
                  value={leaderSelect}
                  onChange={(e) => setLeaderSelect(e.target.value)}
                >
                  <option value="">{t('features.tasks.teamLeaderPick')}</option>
                  {eligibleForLeader.map((assignment) => (
                    <option key={assignment.id} value={assignment.id}>
                      {userNameById.get(assignment.volunteerId) ?? assignment.volunteerId}
                    </option>
                  ))}
                </select>
                <Button
                  size="sm"
                  disabled={
                    !leaderSelect ||
                    leaderSelect === task.teamLeaderAssignmentId ||
                    setTeamLeader.isPending ||
                    task.version === undefined
                  }
                  onClick={async () => {
                    if (task.version === undefined) return
                    try {
                      await setTeamLeader.mutateAsync({
                        taskId: task.id,
                        assignmentId: leaderSelect,
                        version: task.version,
                      })
                      setLeaderSelect('')
                      toast(t('features.tasks.teamLeaderSaved'))
                    } catch {
                      toast(t('common.error'), 'alert')
                    }
                  }}
                >
                  <Crown className="size-4" />
                  {t('features.tasks.teamLeaderSet')}
                </Button>
                {leaderAssignment && (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={clearTeamLeader.isPending || task.version === undefined}
                    onClick={async () => {
                      if (task.version === undefined) return
                      try {
                        await clearTeamLeader.mutateAsync({ taskId: task.id, version: task.version })
                        toast(t('features.tasks.teamLeaderCleared'))
                      } catch {
                        toast(t('common.error'), 'alert')
                      }
                    }}
                  >
                    {t('features.tasks.teamLeaderClear')}
                  </Button>
                )}
              </div>
            )}
            {leaderEditable && eligibleForLeader.length === 0 && (
              <p className="mt-2 text-[11px] text-muted-foreground">
                {t('features.tasks.teamLeaderNoneEligible')}
              </p>
            )}
          </Card>

          {!readOnly && isAreaLeader && !writeLocked && (
            <Card className="space-y-2 p-6">
              <p className="lbl-mono">{t('common.actions')}</p>
              {/* Khi nào việc bắt đầu: `startAt` là lịch dự kiến, còn NOT_STARTED → IN_PROGRESS
                  xảy ra khi leader duyệt đơn check-in của TNV (POST /attendance-requests/{id}/approve). */}
              <div className="space-y-0.5 rounded-md border border-border/60 bg-muted/20 px-3 py-2">
                <p className="text-[11px] font-semibold text-foreground">
                  {t('features.tasks.startPlanTitle')}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {task.startAt ? viDateTime(task.startAt) : t('features.tasks.startDateNone')}
                </p>
                {task.backendStatus === 'OPEN' && (
                  <p className="text-[11px] text-muted-foreground">
                    {t('features.tasks.startPlanOpen')}
                  </p>
                )}
                {task.backendStatus === 'NOT_STARTED' && (
                  <p className="text-[11px] text-muted-foreground">
                    {t('features.tasks.startViaAttendance')}
                  </p>
                )}
                {task.backendStatus === 'IN_PROGRESS' && (
                  <p className="text-[11px] text-muted-foreground">
                    {t('features.tasks.startedAlready')}
                  </p>
                )}
              </div>
              {(eligibilityPending || startUnknown || startEligibility) && (
                <div className="space-y-1 rounded-md border border-border/60 bg-muted/20 px-3 py-2">
                  <p className="text-[11px] font-semibold text-foreground">
                    {t('features.tasks.startEligibilityTitle')}
                  </p>
                  {eligibilityPending ? (
                    <p className="text-[11px] text-muted-foreground">
                      {t('features.tasks.startEligibilityChecking')}
                    </p>
                  ) : startUnknown ? (
                    <div className="space-y-1">
                      <p className="text-[11px] text-status-warn">
                        {t('features.tasks.startEligibilityUnknown')}
                      </p>
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 px-2 text-[11px]"
                        onClick={() => void refetchEligibility()}
                      >
                        {t('common.retry')}
                      </Button>
                    </div>
                  ) : startEligibility ? (
                    <>
                      <StartConditionRow
                        ok={!startBlockers.some((row) => row.code === 'TASK_START_NOT_DUE')}
                        label={t('features.tasks.startConditionTime', {
                          time: task.startAt ? viDateTime(task.startAt) : t('features.tasks.startDateNone'),
                        })}
                      />
                      <StartConditionRow
                        ok={startEligibility.acceptedMembers >= startEligibility.requiredMembers}
                        label={t('features.tasks.startConditionMembers', {
                          accepted: startEligibility.acceptedMembers,
                          required: startEligibility.requiredMembers,
                        })}
                      />
                      <StartConditionRow
                        ok={startEligibility.materialShortages.length === 0}
                        unknown={!startEligibility.materialsKnown}
                        label={
                          !startEligibility.materialsKnown
                            ? t('features.tasks.startConditionMaterialsUnknown')
                            : startEligibility.materialShortages.length === 0
                              ? t('features.tasks.startConditionMaterialsOk')
                              : t('features.tasks.startConditionMaterialsShort', {
                                  count: startEligibility.materialShortages.length,
                                })
                        }
                      />
                      {startBlockers.map((blocker) => (
                        <p key={blocker.code} className="text-[11px] text-status-alert">
                          {t(`errors.${blocker.code}`, { defaultValue: blocker.detail })}
                        </p>
                      ))}
                    </>
                  ) : null}
                </div>
              )}
              {(task.backendStatus === 'NOT_STARTED' || task.backendStatus === 'IN_PROGRESS') && (
                <Button
                  variant="outline"
                  className="w-full"
                  onClick={() => navigate('/leader/timesheets')}
                >
                  <ClipboardCheck className="size-4" />
                  {t('features.tasks.openTimesheets')}
                </Button>
              )}
              {/* 03/12/2026: bỏ phát hành việc; việc đang mở bắt đầu trực tiếp. */}
              {(task.backendStatus === 'OPEN' || task.backendStatus === 'NOT_STARTED') && (
                <Button
                  className="w-full"
                  onClick={() => {
                    if (startTask.isPending) return
                    if (startBlockers.length > 0 || startUnknown) setReleaseConfirm('start')
                    else void beginTask()
                  }}
                  disabled={startTask.isPending}
                >
                  <Play className="size-4" />
                  {t('features.tasks.start')}
                </Button>
              )}
              {task.backendStatus === 'SUBMITTED' && (
                <>
                  <Button
                    className="w-full"
                    disabled={approveTask.isPending || unmetApproval.length > 0}
                    title={unmetApproval.length > 0 ? unmetApproval.join(' · ') : undefined}
                    onClick={() =>
                      run(
                        () =>
                          approveTask.mutateAsync({
                            taskId: task.id,
                            version: task.version,
                          }),
                        t('features.tasks.approved', { name: task.title }),
                      )
                    }
                  >
                    {t('features.tasks.approve')}
                  </Button>
                  {unmetApproval.length > 0 ? (
                    <div className="rounded-md border border-status-pendingText/25 bg-status-pendingBg px-3 py-2 text-[11px] font-medium text-status-pendingText">
                      <p>{t('features.tasks.acceptBlockedTitle')}</p>
                      <ul className="mt-1 list-disc pl-4">
                        {unmetApproval.map((item, index) => (
                          <li key={index}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                  <Button
                    variant="outline"
                    className="w-full"
                    onClick={() => {
                      setRevisionReason('')
            setUnmetCriteria([])
                      setRevisionOpen(true)
                    }}
                  >
                    {t('features.tasks.requestRevision')}
                  </Button>
                </>
              )}
              {task.backendStatus !== 'OPEN' && task.backendStatus !== 'SUBMITTED' && (
                <p className="text-[11px] font-medium text-amber-700">
                  {t('features.tasks.editOnlyWhenOpen')}
                </p>
              )}
              {task.backendStatus !== 'COMPLETED' && task.backendStatus !== 'CANCELLED' && (
                <Button
                  variant="outline"
                  className="w-full"
                  onClick={() => {
                    setCancelReason('')
                    setCancelOpen(true)
                  }}
                >
                  {t('features.tasks.cancelTask')}
                </Button>
              )}
              <p className="text-[11px] text-muted-foreground">
                {t('features.tasks.editOnlyWhenOpen')}
              </p>
            </Card>
          )}
        </div>
      </div>

      {/* Dialog: Phân công tình nguyện viên — POST /tasks/{taskId}/assignments */}
      {assignOpen && (
        <Dialog
          open
          onClose={() => setAssignOpen(false)}
          title={t('features.tasks.assignVolunteer')}
          footer={
            <>
              <Button variant="outline" onClick={() => setAssignOpen(false)}>
                {t('common.cancel')}
              </Button>
              <Button
                disabled={!assignVolunteerId || assignVolunteer.isPending}
                onClick={async () => {
                  try {
                    await assignVolunteer.mutateAsync({
                      taskId: task.id,
                      volunteerId: assignVolunteerId,
                      note: assignNote.trim() || null,
                    })
                    toast(
                      t('features.tasks.assigned', {
                        name: userNameById.get(assignVolunteerId) ?? '',
                      }),
                    )
                    setAssignOpen(false)
                    setAssignNote('')
                  } catch (error) {
                    toast(error instanceof ApiError ? error.message : t('common.error'), 'alert')
                  }
                }}
              >
                {t('features.tasks.assignVolunteer')}
              </Button>
            </>
          }
        >
          <div className="space-y-3">
            <div className="space-y-1">
              <Label htmlFor="task-assign-volunteer">
                {isPurchaseTask ? t('features.tasks.assignBuyer') : t('features.tasks.volunteer')}
              </Label>
              <select
                id="task-assign-volunteer"
                className="h-10 w-full rounded-md border border-border bg-card px-3 text-sm font-semibold text-foreground"
                value={assignVolunteerId}
                onChange={(e) => setAssignVolunteerId(e.target.value)}
              >
                <option value="">{t('common.selectPlaceholder')}</option>
                {/* 13/11/2026: trưởng khu chỉ phân công người của khu mình. BE trả sẵn danh sách
                    theo cộng đoàn của khu (`/volunteer-matches`), nên dùng luôn danh sách đó.
                    26/11/2026: task PURCHASE lấy người mua từ danh sách user giáo xứ (PARISH). */}
                {isPurchaseTask
                  ? buyerCandidates.map((buyer) => (
                      <option key={buyer.id} value={buyer.id}>
                        {buyer.name}
                      </option>
                    ))
                  : volunteerMatches.map((match) => (
                      <option key={match.volunteerId} value={match.volunteerId}>
                        {match.displayName}
                      </option>
                    ))}
              </select>
              <p className="text-[11px] text-muted-foreground">
                {isPurchaseTask ? t('features.tasks.assignBuyerHint') : t('features.tasks.assignScopeHint')}
              </p>
              {!isPurchaseTask && volunteerMatches.length === 0 && (
                <div className="rounded-md border border-dashed border-border px-3 py-2">
                  <p className="text-[11px] text-muted-foreground">
                    {t('features.tasks.assignScopeEmpty')}
                  </p>
                  <Button
                    size="sm"
                    variant="outline"
                    className="mt-2"
                    onClick={() => navigate('/leader/support')}
                  >
                    {t('features.tasks.createSupportRequest')}
                  </Button>
                </div>
              )}
            </div>
            <div className="space-y-1">
              <Label htmlFor="task-assign-note">{t('features.tasks.assignNote')}</Label>
              <textarea
                id="task-assign-note"
                rows={3}
                maxLength={2000}
                className={TEXTAREA_CLS}
                value={assignNote}
                onChange={(e) => setAssignNote(e.target.value)}
              />
            </div>

            {!isPurchaseTask && volunteerMatches.length > 0 && (
              <div className="space-y-1">
                <Label>{t('features.tasks.volunteerMatches')}</Label>
                <ul className="max-h-40 space-y-1 overflow-y-auto rounded-md border border-border/60 p-1">
                  {volunteerMatches.map((match) => (
                    <li key={match.volunteerId}>
                      <button
                        type="button"
                        onClick={() => setAssignVolunteerId(match.volunteerId)}
                        className={`flex w-full items-center justify-between gap-2 rounded px-2 py-1 text-left text-xs transition-colors ${
                          assignVolunteerId === match.volunteerId
                            ? 'bg-brand-pine/10 font-semibold text-foreground'
                            : 'text-muted-foreground hover:bg-muted/30'
                        }`}
                      >
                        <span className="truncate">{match.displayName}</span>
                        <span className="shrink-0">
                          {match.hasScheduleConflict
                            ? t('features.tasks.matchConflict')
                            : match.sameCommunity
                              ? t('features.tasks.matchSameCommunity')
                              : ''}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </Dialog>
      )}

      {materialReportOpen && task && (
        <TaskMaterialReportDialog taskId={task.id} onClose={() => setMaterialReportOpen(false)} />
      )}

      {/* Dialog: Ghi nhận vắng mặt — POST /task-assignments/{id}/no-show (P2-2) */}      {noShowTarget && (
        <Dialog
          open
          onClose={() => setNoShowTarget(null)}
          title={t('features.tasks.markNoShowTitle', { name: noShowTarget.name })}
          footer={
            <>
              <Button variant="outline" onClick={() => setNoShowTarget(null)}>
                {t('common.cancel')}
              </Button>
              <Button
                variant="destructive"
                disabled={noShowReason.trim().length === 0 || markNoShow.isPending}
                onClick={async () => {
                  try {
                    await markNoShow.mutateAsync({
                      taskId: task.id,
                      assignmentId: noShowTarget.id,
                      reason: noShowReason.trim(),
                      version: noShowTarget.version,
                    })
                    toast(t('features.tasks.noShowSaved'))
                    setNoShowTarget(null)
                  } catch (error) {
                    toast(error instanceof ApiError ? error.message : t('common.error'), 'alert')
                  }
                }}
              >
                {t('features.tasks.markNoShow')}
              </Button>
            </>
          }
        >
          <div className="space-y-2">
            <p className="text-sm text-muted-foreground">{t('features.tasks.markNoShowHint')}</p>
            <Label htmlFor="no-show-reason">{t('features.tasks.noShowReason')}</Label>
            <textarea
              id="no-show-reason"
              className={TEXTAREA_CLS}
              rows={3}
              value={noShowReason}
              onChange={(e) => setNoShowReason(e.target.value)}
            />
          </div>
        </Dialog>
      )}

      {/* Dialog: Huỷ việc — POST /tasks/{taskId}/cancel */}
      {cancelOpen && (
        <Dialog
          open
          onClose={() => setCancelOpen(false)}
          title={t('features.tasks.cancelTask')}
          footer={
            <>
              <Button variant="outline" onClick={() => setCancelOpen(false)}>
                {t('common.cancel')}
              </Button>
              <Button
                variant="destructive"
                disabled={!cancelReason.trim() || cancelTask.isPending}
                onClick={async () => {
                  try {
                    await cancelTask.mutateAsync({
                      taskId: task.id,
                      version: task.version,
                      reason: cancelReason.trim(),
                    })
                    toast(t('features.tasks.cancelled', { name: task.title }))
                    setCancelOpen(false)
                  } catch (error) {
                    toast(error instanceof ApiError ? error.message : t('common.error'), 'alert')
                  }
                }}
              >
                {t('features.tasks.cancelTask')}
              </Button>
            </>
          }
        >
          <div className="space-y-2">
            <Label htmlFor="cancel-reason">{t('features.tasks.cancelReason')}</Label>
            <textarea
              id="cancel-reason"
              rows={3}
              maxLength={500}
              className={TEXTAREA_CLS}
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
            />
          </div>
        </Dialog>
      )}

      {/* Dialog: Vật tư yêu cầu — PUT /tasks/{taskId}/materials */}
      {materialsOpen && (
        <Dialog
          open
          onClose={() => setMaterialsOpen(false)}
          title={t('features.tasks.assignMaterials')}
          footer={
            <>
              <Button variant="outline" onClick={() => setMaterialsOpen(false)}>
                {t('common.cancel')}
              </Button>
              <Button
                disabled={replaceMaterials.isPending}
                onClick={async () => {
                  const rows = materialRows.filter(
                    (row) => row.materialId && Number(row.quantity) > 0,
                  )
                  try {
                    await replaceMaterials.mutateAsync({
                      taskId: task.id,
                      version: task.version ?? 1,
                      materials: rows.map((row) => ({
                        materialId: row.materialId,
                        requiredQuantity: Number(row.quantity),
                      })),
                    })
                    setMaterialRows([{ materialId: '', quantity: '1' }])
                    toast(t('features.tasks.materialsSaved'))
                    setMaterialsOpen(false)
                  } catch (error) {
                    toast(error instanceof ApiError ? error.message : t('common.error'), 'alert')
                  }
                }}
              >
                {t('common.save')}
              </Button>
            </>
          }
        >
          <div className="space-y-2">
            {materialRows.map((row, index) => (
              <div key={index} className="flex items-center gap-2">
                <select
                  aria-label={t('features.tasks.materials')}
                  className="h-10 flex-1 rounded-md border border-border bg-card px-3 text-sm"
                  value={row.materialId}
                  onChange={(e) =>
                    setMaterialRows((prev) =>
                      prev.map((item, i) =>
                        i === index ? { ...item, materialId: e.target.value } : item,
                      ),
                    )
                  }
                >
                  <option value="">{t('common.selectPlaceholder')}</option>
                  {materials.map((material) => (
                    <option key={material.id} value={material.id}>
                      {material.name} ({material.unit})
                    </option>
                  ))}
                </select>
                <Input
                  type="number"
                  min={0.01}
                  step="0.01"
                  aria-label={t('features.inventory.adjustQuantity')}
                  className="w-24"
                  value={row.quantity}
                  onChange={(e) =>
                    setMaterialRows((prev) =>
                      prev.map((item, i) =>
                        i === index ? { ...item, quantity: e.target.value } : item,
                      ),
                    )
                  }
                />
              </div>
            ))}
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setMaterialRows((prev) => [...prev, { materialId: '', quantity: '1' }])}
            >
              <Plus className="size-4" />
              {t('features.tasks.addMaterialRow')}
            </Button>
          </div>
        </Dialog>
      )}

      {/* Dialog: Từ chối đơn đăng ký — POST /task-applications/{id}/reject (lý do bắt buộc). */}
      {rejectTarget && (
        <Dialog
          open
          onClose={() => setRejectTarget(null)}
          title={t('features.tasks.applicationRejectTitle')}
          footer={
            <>
              <Button variant="outline" onClick={() => setRejectTarget(null)}>
                {t('common.cancel')}
              </Button>
              <Button
                disabled={!rejectReason.trim() || rejectApplication.isPending}
                onClick={async () => {
                  try {
                    await rejectApplication.mutateAsync({
                      applicationId: rejectTarget.id,
                      taskId: task.id,
                      version: rejectTarget.version,
                      reason: rejectReason.trim(),
                    })
                    toast(
                      t('features.tasks.applicationRejected', {
                        name: userNameById.get(rejectTarget.volunteerId) ?? '',
                      }),
                    )
                    setRejectTarget(null)
                  } catch (error) {
                    toast(error instanceof ApiError ? error.message : t('common.error'), 'alert')
                  }
                }}
              >
                {t('features.tasks.applicationReject')}
              </Button>
            </>
          }
        >
          <div className="space-y-2">
            <p className="text-xs text-muted-foreground">
              {userNameById.get(rejectTarget.volunteerId) ?? rejectTarget.volunteerId}
            </p>
            <Label htmlFor="task-application-reject-reason">
              {t('features.tasks.applicationRejectReason')}
            </Label>
            <textarea
              id="task-application-reject-reason"
              rows={3}
              maxLength={1000}
              className={TEXTAREA_CLS}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
            />
          </div>
        </Dialog>
      )}

      {/* Dialog: Yêu cầu sửa lại — POST /tasks/{taskId}/request-revision */}
      {revisionOpen && (
        <Dialog
          open
          onClose={() => setRevisionOpen(false)}
          title={t('features.tasks.requestRevision')}
          footer={
            <>
              <Button variant="outline" onClick={() => setRevisionOpen(false)}>
                {t('common.cancel')}
              </Button>
              <Button
                disabled={!revisionReason.trim() || requestRevision.isPending}
                onClick={async () => {
                  try {
                    const unmet = unmetCriteria.length
                      ? `\n\n${t('features.tasks.criteriaUnmetLabel', { defaultValue: 'Tiêu chí chưa đạt' })}:\n` +
                        unmetCriteria.map((index) => `- ${criteriaList[index] ?? ''}`).join('\n')
                      : ''
                    await requestRevision.mutateAsync({
                      taskId: task.id,
                      version: task.version,
                      reason: `${revisionReason.trim()}${unmet}`.slice(0, 2000),
                    })
                    toast(t('features.tasks.revisionRequested', { name: task.title }))
                    setRevisionOpen(false)
                  } catch (error) {
                    toast(error instanceof ApiError ? error.message : t('common.error'), 'alert')
                  }
                }}
              >
                {t('features.tasks.requestRevision')}
              </Button>
            </>
          }
        >
          <div className="space-y-2">
            {criteriaList.length > 0 && (
              <div className="space-y-1.5 rounded-md border border-border/60 bg-muted/10 p-3">
                <p className="text-xs font-semibold text-foreground">
                  {t('features.tasks.criteriaUnmetPick', {
                    defaultValue: 'Tiêu chí nào chưa đạt? (TNV sẽ thấy các mục này để sửa)',
                  })}
                </p>
                {criteriaList.map((criterion, index) => (
                  <label key={`${index}-${criterion}`} className="flex items-start gap-2 text-sm text-foreground">
                    <input
                      type="checkbox"
                      className="mt-[3px] size-4 accent-[#A33F37]"
                      checked={unmetCriteria.includes(index)}
                      onChange={(event) =>
                        setUnmetCriteria((prev) =>
                          event.target.checked
                            ? [...prev, index]
                            : prev.filter((value) => value !== index),
                        )
                      }
                    />
                    <span className="min-w-0 flex-1">{criterion}</span>
                  </label>
                ))}
              </div>
            )}
            <Label htmlFor="task-revision-reason">{t('features.tasks.revisionNote')}</Label>
            <textarea
              id="task-revision-reason"
              rows={3}
              maxLength={2000}
              className={TEXTAREA_CLS}
              placeholder={t('features.tasks.revisionReasonPlaceholder')}
              value={revisionReason}
              onChange={(e) => setRevisionReason(e.target.value)}
            />
          </div>
        </Dialog>
      )}

      {/* F-18: xác nhận khi bắt đầu lúc còn thiếu điều kiện — vẫn cho phép nhưng nêu rõ thiếu gì. */}
      {releaseConfirm && (
        <Dialog
          open
          onClose={() => setReleaseConfirm(null)}
          title={t('features.tasks.releaseAnywayTitle')}
          footer={
            <>
              <Button variant="outline" onClick={() => setReleaseConfirm(null)}>
                {t('common.cancel')}
              </Button>
              <Button
                onClick={() => {
                  setReleaseConfirm(null)
                  void beginTask()
                }}
              >
                {t('features.tasks.releaseAnywayConfirm')}
              </Button>
            </>
          }
        >
          <div className="space-y-2 text-sm">
            <p>{t('features.tasks.releaseAnywayDesc')}</p>
            {startUnknown ? (
              <p className="text-xs text-status-warn">{t('features.tasks.startEligibilityUnknown')}</p>
            ) : null}
            {startBlockers.length > 0 ? (
              <ul className="list-disc space-y-1 pl-5 text-xs text-status-warn">
                {startBlockers.map((blocker) => (
                  <li key={blocker.code}>
                    {t(`errors.${blocker.code}`, { defaultValue: blocker.detail })}
                  </li>
                ))}
                {startEligibility && startEligibility.materialShortages.length > 0 ? (
                  <li>
                    {t('features.tasks.startConditionMaterialsShort', {
                      count: startEligibility.materialShortages.length,
                    })}
                  </li>
                ) : null}
              </ul>
            ) : null}
          </div>
        </Dialog>
      )}

      {/* Dialog G5: Sửa Tiêu chí hoàn thành */}
      {editingCriteria && (
        <Dialog
          open
          onClose={() => setEditingCriteria(false)}
          title={t('features.tasks.completionCriteriaTitle')}
          footer={
            <>
              <Button variant="outline" onClick={() => setEditingCriteria(false)}>
                {t('common.cancel')}
              </Button>
              <Button
                onClick={async () => {
                  try {
                    await replaceCriteria.mutateAsync({
                      taskId: task.id,
                      completionCriteria: criteriaValue.trim() || null,
                      version: task.version ?? 1,
                    })
                    toast(t('features.tasks.completionCriteriaUpdated'))
                    setEditingCriteria(false)
                  } catch (error) {
                    toast(error instanceof ApiError ? error.message : t('common.error'), 'alert')
                  }
                }}
              >
                {t('common.save')}
              </Button>
            </>
          }
        >
          <div className="space-y-2">
            <Label htmlFor="task-completion-criteria">{t('features.tasks.completionCriteriaSub')}</Label>
            <textarea
              id="task-completion-criteria"
              rows={4}
              maxLength={4000}
              placeholder={t('features.tasks.completionCriteriaPlaceholder')}
              className={TEXTAREA_CLS}
              value={criteriaValue}
              onChange={(e) => setCriteriaValue(e.target.value)}
            />
          </div>
        </Dialog>
      )}

      {/* Dialog G6: Chọn kỹ năng yêu cầu (multi-select) */}
      {editingSkills && (
        <Dialog
          open
          onClose={() => setEditingSkills(false)}
          title={t('features.tasks.skillsRequiredTitle')}
          footer={
            <>
              <Button variant="outline" onClick={() => setEditingSkills(false)}>
                {t('common.cancel')}
              </Button>
              <Button
                onClick={async () => {
                  try {
                    const reqSkills = selectedSkills.map(sId => ({
                      skillId: sId,
                      requiredSkillLevel: DEFAULT_TASK_SKILL_LEVEL,
                      requiredVolunteerCount: 1,
                    }))
                    await replaceSkills.mutateAsync({
                      taskId: task.id,
                      skills: reqSkills,
                      version: task.version ?? 1,
                    })
                    toast(t('features.tasks.skillsUpdated'))
                    setEditingSkills(false)
                  } catch (error) {
                    toast(error instanceof ApiError ? error.message : t('common.error'), 'alert')
                  }
                }}
              >
                {t('common.save')}
              </Button>
            </>
          }
        >
          <div className="space-y-3">
            <p className="text-xs text-muted-foreground">{t('features.tasks.skillsRequiredSub')}</p>
            <div className="grid grid-cols-1 gap-2">
              {skillsCatalog.map((sk) => {
                const checked = selectedSkills.includes(sk.id)
                return (
                  <label
                    key={sk.id}
                    className={`flex cursor-pointer items-center justify-between rounded-md border p-3 text-sm transition-all ${
                      checked
                        ? 'border-brand-pine bg-brand-pine/10 font-semibold text-foreground'
                        : 'border-border bg-card text-muted-foreground hover:bg-muted/30'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        value={sk.id}
                        checked={checked}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedSkills(prev => [...prev, sk.id])
                          } else {
                            setSelectedSkills(prev => prev.filter(x => x !== sk.id))
                          }
                        }}
                        className="rounded border-border text-brand-pine focus:ring-brand-pine"
                      />
                      <span>{sk.name}</span>
                    </div>
                    <span className="rounded bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                      {sk.code}
                    </span>
                  </label>
                )
              })}
            </div>
          </div>
        </Dialog>
      )}
    </div>
  )
}
