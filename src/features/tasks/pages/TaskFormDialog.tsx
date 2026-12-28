// Dialog tạo/sửa việc — RHF + zod: title, area (leader khóa về khu của mình
// qua fixedAreaId; committee/parish tự chọn), skills (checkbox group
// /api/skills), estimateHours, volunteersNeeded, materialIds (checkbox group
// vật tư của khu đang chọn), dueDate. Select native + style trùng Input.
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { CriteriaEditor } from '../components/CriteriaEditor'
import { Label } from '@/components/ui/label'
import { useToast } from '@/components/ui/toast'
import { useScopedAreas, useSeasons } from '@/features/areas/api'
import { isSeasonStartBeforeChristmasEve } from '@/features/season/dateRules'
import { useMaterials } from '@/features/materials/api'
import { viDate } from '@/lib/format'
import {
  DEFAULT_TASK_SKILL_LEVEL,
  useCreateTask,
  useReplaceTaskMaterials,
  useReplaceTaskSkills,
  useSkillsCatalog,
  useUpdateTask,
} from '../api'
import { ApiError } from '@/lib/api'
import type { Task } from '@/types'
import { useAuth } from '@/lib/auth'
import { sceneRepository } from '@/features/builder/repository'
import { linkTask, unlinkTask } from '@/features/builder/scene'
import { syncSceneDesign } from '@/features/builder/designLink'
import type { ConstructionScene } from '@/features/builder/types'

export const SELECT_CLS =
  'flex h-10 w-full rounded-md border border-border bg-card px-3 py-2 text-sm text-foreground transition-colors focus-visible:outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30'

// Trống → undefined để báo lỗi thay vì coerce 0 (pattern SeasonFormDialog);
// ràng buộc min/int nằm trong schema con vì preprocess trả ZodEffects.
const num = (inner: z.ZodNumber) =>
  z.preprocess((v) => (v === '' || v == null ? undefined : v), inner)

function toLocalDatetimeString(date: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function formatInitialStartAt(isoOrDateStr?: string | null): string {
  if (!isoOrDateStr) return toLocalDatetimeString()
  const d = new Date(isoOrDateStr)
  return isNaN(d.getTime()) ? toLocalDatetimeString() : toLocalDatetimeString(d)
}

const schema = z.object({
  title: z.string().trim().min(1, 'features.tasks.nameRequired'),
  description: z.string(),
  // 26/11/2026: tiêu chí hoàn thành là bắt buộc khi tạo/sửa việc.
  submittedNotes: z.string().trim().min(10, 'features.tasks.criteriaRequired'),
  areaId: z.string().min(1, 'features.tasks.areaRequired'),
  skills: z.array(z.string()),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'], {
    errorMap: () => ({ message: 'features.tasks.priorityRequired' }),
  }),
  startAt: z.string().min(1, 'features.tasks.startAtRequired'),
  estimateHours: num(
    z.coerce
      .number({ invalid_type_error: 'features.tasks.hoursInvalid' })
      // BE CreateTaskRequest: EstimatedMinutes Range(1, 599999) → 0 giờ = 400.
      .min(0.1, 'features.tasks.hoursInvalid'),
  ),
  volunteersNeeded: num(
    z.coerce
      .number({ invalid_type_error: 'features.tasks.neededInvalid' })
      .min(1, 'features.tasks.neededInvalid')
      .int('features.tasks.neededInvalid'),
  ),
  materialIds: z.array(z.string()),
  dueDate: z.string().min(1, 'features.tasks.dueDateRequired'),
  // Việc thu dọn cuối mùa (BE TaskType.DISMANTLE) không tính vào điều kiện hoàn thành khu.
  taskType: z.enum(['WORK', 'DISMANTLE']),
  // 02/12/2026: hướng dẫn làm (cách làm) — BE giới hạn 4000 ký tự.
  workInstructions: z.string().max(4000, 'features.tasks.workInstructionsTooLong'),
})

type FormData = z.infer<typeof schema>

export function TaskFormDialog({
  onClose,
  task,
  fixedAreaId,
  initialLayerId,
  initialTitle,
  initialWorkInstructions,
}: {
  onClose: () => void
  task?: Task | null // null/undefined = create
  fixedAreaId?: string // leader: khóa khu (không hiện select khu)
  /** 02/12/2026: tạo từ trình dựng 3D → chọn sẵn lớp và điền sẵn hướng dẫn làm. */
  initialLayerId?: string
  initialTitle?: string
  initialWorkInstructions?: string
}) {
  const { t } = useTranslation()
  const toast = useToast()
  const { user } = useAuth()
  const { data: areas = [] } = useScopedAreas()
  // Danh mục kỹ năng dùng id (GUID) — BE nhận `skillId` trong PUT /tasks/{id}/skills.
  const { data: skills = [] } = useSkillsCatalog()
  const create = useCreateTask()
  const update = useUpdateTask()
  const replaceSkills = useReplaceTaskSkills()
  const replaceMaterials = useReplaceTaskMaterials()
  const editing = Boolean(task)
  // Số lượng từng vật tư (BE lưu `requiredQuantity`); mặc định 1 nếu chưa nhập.
  const [materialQty, setMaterialQty] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      (task?.materialRequirements ?? []).map((row) => [
        row.materialId,
        String(row.requiredQuantity),
      ]),
    ),
  )

  const {
    register,
    handleSubmit,
    watch,
    setError,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
    // Cha mount dialog có điều kiện → mỗi lần mở là form mới create/edit.
    defaultValues: task
      ? {
          title: task.title,
          description: task.description,
          submittedNotes: task.submittedNotes ?? '',
          areaId: task.areaId,
          skills: task.skillIds ?? [],
          priority: task.priority ?? 'MEDIUM',
          startAt: formatInitialStartAt(task.startAt),
          estimateHours: task.estimateHours,
          volunteersNeeded: task.volunteersNeeded,
          materialIds: task.materialIds,
          dueDate: task.dueDate,
          taskType: task.taskType === 'DISMANTLE' ? 'DISMANTLE' : 'WORK',
          workInstructions: task.workInstructions ?? '',
        }
      : {
          title: initialTitle ?? '',
          description: '',
          submittedNotes: '',
          areaId: fixedAreaId ?? '',
          skills: [],
          priority: 'MEDIUM',
          startAt: toLocalDatetimeString(),
          estimateHours: 1,
          volunteersNeeded: 1,
          materialIds: [],
          dueDate: '',
          taskType: 'WORK',
          workInstructions: initialWorkInstructions ?? '',
        },
  })

  const areaId = watch('areaId')
  const { data: materials = [] } = useMaterials(areaId || undefined)
  const [designScene, setDesignScene] = useState<ConstructionScene | null>(null)
  const [linkedLayerId, setLinkedLayerId] = useState('')

  useEffect(() => {
    let live = true
    setDesignScene(null)
    setLinkedLayerId('')
    if (!areaId) return () => { live = false }
    void sceneRepository
      .load(areaId)
      .then((scene) => {
        if (!live) return
        setDesignScene(scene)
        if (!scene) return
        if (task) {
          const linked = scene.layers.find((layer) => layer.taskIds.includes(task.id))
          setLinkedLayerId(linked?.id ?? '')
        } else if (initialLayerId && scene.layers.some((layer) => layer.id === initialLayerId)) {
          // Tạo việc từ builder: gắn sẵn vào đúng lớp vừa bấm.
          setLinkedLayerId(initialLayerId)
        }
      })
      .catch(() => {
        // Không đọc được bản thiết kế (mất mạng/mất quyền) → vẫn tạo được việc, chỉ
        // không chọn sẵn lớp (UI hiện `designLayerMissing`).
        if (live) setDesignScene(null)
      })
    return () => { live = false }
  }, [areaId, task, initialLayerId])

  const saveTaskDesignLink = async (taskId: string) => {
    if (!designScene) return
    let next = designScene
    for (const layer of next.layers) {
      if (layer.taskIds.includes(taskId)) next = unlinkTask(next, layer.id, taskId)
    }
    if (linkedLayerId) next = linkTask(next, linkedLayerId, taskId)
    const saved = await sceneRepository.save(next)
    setDesignScene(saved)
    syncSceneDesign({
      areaId: saved.workAreaId,
      scene: saved,
      userId: user?.id ?? 'system',
    })
  }
  // BE chặn deadline của task vượt deadline khu vực (`TASK_DATE_OUT_OF_WORK_AREA`).
  const areaDeadline = areas.find((a) => a.id === areaId)?.deadline?.slice(0, 10)
  const { data: seasons = [] } = useSeasons()
  const selectedSeason = seasons.find((season) => season.id === areas.find((area) => area.id === areaId)?.seasonId)
  const selectedMaterialIds = watch('materialIds') ?? []
  const materialRows = selectedMaterialIds.map((materialId) => ({
    materialId,
    requiredQuantity: Number(materialQty[materialId] ?? 1) || 1,
  }))

  const onSubmit = async (data: FormData) => {
    const season = seasons.find((item) => item.id === areas.find((area) => area.id === data.areaId)?.seasonId)
    if (!season) {
      toast(t('features.schedule.seasonUnavailable'), 'alert')
      return
    }
    const startDate = data.startAt.slice(0, 10)
    if (startDate < season.startDate) {
      setError('startAt', { type: 'validate', message: 'features.schedule.startBeforeSeason' })
      return
    }
    if (!isSeasonStartBeforeChristmasEve(startDate, Number(season.startDate.slice(0, 4)))) {
      setError('startAt', { type: 'validate', message: 'features.schedule.startBeforeChristmasEve' })
      return
    }
    try {
      if (areaDeadline && data.dueDate && data.dueDate > areaDeadline) {
        toast(
          t('features.tasks.dueAfterAreaDeadline', { date: viDate(areaDeadline) }),
          'alert',
        )
        return
      }
      if (editing && task) {
        // G4: Chặn gửi rỗng / không có thay đổi nào so với task hiện tại
        const isUnchanged =
          data.title.trim() === task.title.trim() &&
          (data.description || '') === (task.description || '') &&
          (data.submittedNotes || '') === (task.submittedNotes || '') &&
          (data.priority || 'MEDIUM') === (task.priority || 'MEDIUM') &&
          (data.startAt || '') === formatInitialStartAt(task.startAt) &&
          Number(data.estimateHours) === Number(task.estimateHours) &&
          Number(data.volunteersNeeded) === Number(task.volunteersNeeded) &&
          (data.dueDate || '') === (task.dueDate || '')

        if (isUnchanged) {
          toast(t('features.tasks.noChangesToSave', 'Không có thay đổi nào để lưu'), 'alert')
          return
        }

        const saved = await update.mutateAsync({
          id: task.id,
          version: task.version,
          ...data,
        })
        // Kỹ năng/vật tư không nằm trong PATCH /tasks/{id} — phải PUT riêng, và BE
        // thay TOÀN BỘ danh sách (nên gửi cả khi người dùng bỏ hết để xoá).
        let latest = saved
        if (data.skills.length) {
          latest = await replaceSkills.mutateAsync({
            taskId: task.id,
            skills: data.skills.map((skillId) => ({
              skillId,
              requiredSkillLevel: DEFAULT_TASK_SKILL_LEVEL,
              requiredVolunteerCount: 1,
            })),
            version: latest.version,
          })
        }
        if (materialRows.length || (task.materialRequirements?.length ?? 0) > 0) {
          await replaceMaterials.mutateAsync({
            taskId: task.id,
            materials: materialRows,
            version: latest.version,
          })
        }
        await saveTaskDesignLink(task.id)
        toast(t('features.tasks.updated', { name: data.title }))
      } else {
        const created = await create.mutateAsync({
          ...data,
          assignees: [],
          status: 'TODO',
          submittedPhotos: 0,
        })
        let latest = created
        if (data.skills.length && created?.id) {
          latest = await replaceSkills.mutateAsync({
            taskId: created.id,
            skills: data.skills.map((skillId) => ({
              skillId,
              requiredSkillLevel: DEFAULT_TASK_SKILL_LEVEL,
              requiredVolunteerCount: 1,
            })),
            version: latest.version,
          })
        }
        // Vật tư phải PUT sau khi tạo (CreateTaskRequest không nhận materials).
        if (materialRows.length && created?.id) {
          await replaceMaterials.mutateAsync({
            taskId: created.id,
            materials: materialRows,
            version: latest.version,
          })
        }
        if (created?.id) await saveTaskDesignLink(created.id)
        toast(t('features.tasks.created', { name: data.title }))
      }
      onClose()
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 412) {
        toast(t('features.tasks.concurrencyError', 'Dữ liệu vừa thay đổi ở nơi khác. Vui lòng tải lại trang.'), 'alert')
        return
      }
      toast(t('common.error'), 'alert')
    }
  }

  const err = (msg?: string) =>
    msg ? <p className="mt-1 text-xs font-semibold text-destructive">{t(msg)}</p> : null

  return (
    <Dialog
      closeOnBackdrop={false}
      open
      onClose={onClose}
      size="lg"
      title={editing ? t('features.tasks.edit') : t('features.tasks.create')}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" form="task-form" disabled={isSubmitting}>
            {t('common.save')}
          </Button>
        </>
      }
    >
      <form id="task-form" onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <Label htmlFor="task-title">{t('features.tasks.name')}</Label>
            <Input id="task-title" {...register('title')} />
            {err(errors.title?.message)}
          </div>
          <div>
            <Label htmlFor="task-description">{t('features.tasks.description')}</Label>
            <Input id="task-description" {...register('description')} />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="task-criteria">{t('features.tasks.completionCriteria')} *</Label>
            <CriteriaEditor
              id="task-criteria"
              value={watch('submittedNotes') ?? ''}
              onChange={(text) => setValue('submittedNotes', text, { shouldValidate: true })}
            />
            {err(errors.submittedNotes?.message)}
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="task-instructions">{t('features.tasks.workInstructions')}</Label>
            <textarea
              id="task-instructions"
              rows={4}
              className="w-full rounded-md border border-border bg-card px-3 py-2 text-sm"
              placeholder={t('features.tasks.workInstructionsHint')}
              {...register('workInstructions')}
            />
            <p className="text-xs text-muted-foreground">
              {t('features.tasks.workInstructionsNote')}
            </p>
            {err(errors.workInstructions?.message)}
          </div>
        </div>
        {fixedAreaId ? null : (
          <div>
            <Label htmlFor="task-area">{t('features.tasks.area')}</Label>
            <select id="task-area" className={SELECT_CLS} {...register('areaId')}>
              <option value="">{t('features.tasks.selectPlaceholder')}</option>
              {areas.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
            {err(errors.areaId?.message)}
          </div>
        )}
        {!editing && (
          <div>
            <Label htmlFor="task-type">{t('features.tasks.taskType')}</Label>
            <select id="task-type" className={SELECT_CLS} {...register('taskType')}>
              <option value="WORK">{t('features.tasks.typeWork')}</option>
              <option value="DISMANTLE">{t('features.tasks.typeDismantle')}</option>
            </select>
            <p className="mt-1 text-xs text-muted-foreground">{t('features.tasks.typeDismantleHint')}</p>
          </div>
        )}
        {areaId && (
          <div>
            <Label htmlFor="task-design-layer">{t('features.tasks.designLayer')}</Label>
            {designScene ? (
              <select
                id="task-design-layer"
                className={SELECT_CLS}
                value={linkedLayerId}
                onChange={(event) => setLinkedLayerId(event.target.value)}
              >
                <option value="">{t('features.tasks.designLayerNone')}</option>
                {designScene.layers.map((layer) => (
                  <option key={layer.id} value={layer.id}>{layer.name}</option>
                ))}
              </select>
            ) : (
              <p className="rounded-md border border-dashed border-border bg-muted/20 px-3 py-2 text-xs text-muted-foreground">
                {t('features.tasks.designLayerMissing')}
              </p>
            )}
          </div>
        )}
        <div>
          <Label className="mb-1.5 block">{t('features.tasks.skills')}</Label>
          <div className="flex flex-wrap gap-2">
            {skills.map((s) => {
              const checked = (watch('skills') ?? []).includes(s.id)
              return (
                <label
                  key={s.id}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-all ${
                    checked
                      ? 'border-brand-pine bg-brand-pine text-white'
                      : 'border-border bg-card text-foreground hover:border-brand-pine/50 hover:bg-muted/50'
                  }`}
                >
                  <input
                    type="checkbox"
                    value={s.id}
                    className="sr-only"
                    {...register('skills')}
                  />
                  <span>{checked ? '' : '+ '}{s.name}</span>
                </label>
              )
            })}
          </div>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <Label htmlFor="task-priority">{t('features.tasks.priority')}</Label>
            <select id="task-priority" className={SELECT_CLS} {...register('priority')}>
              <option value="LOW">{t('priority.LOW')}</option>
              <option value="MEDIUM">{t('priority.MEDIUM')}</option>
              <option value="HIGH">{t('priority.HIGH')}</option>
              <option value="CRITICAL">{t('priority.CRITICAL')}</option>
            </select>
            {err(errors.priority?.message)}
          </div>
          <div>
            <Label htmlFor="task-start">{t('features.tasks.startAt')}</Label>
            <Input id="task-start" type="datetime-local" className="tabular"
              min={selectedSeason ? `${selectedSeason.startDate}T00:00` : undefined}
              max={selectedSeason ? `${selectedSeason.startDate.slice(0, 4)}-12-23T23:59` : undefined}
              {...register('startAt')} />
            {err(errors.startAt?.message)}
          </div>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <Label htmlFor="task-hours">{t('features.tasks.estimateHours')}</Label>
            <Input id="task-hours" type="number" min={0} step="0.5" className="tabular" {...register('estimateHours')} />
            {err(errors.estimateHours?.message)}
          </div>
          <div>
            <Label htmlFor="task-needed">{t('features.tasks.volunteersNeeded')}</Label>
            <Input id="task-needed" type="number" min={1} step="1" className="tabular" {...register('volunteersNeeded')} />
            {err(errors.volunteersNeeded?.message)}
          </div>
          <div>
            <Label htmlFor="task-due">{t('features.tasks.dueDate')}</Label>
            <Input
              id="task-due"
              type="date"
              className="tabular"
              max={areaDeadline}
              {...register('dueDate')}
            />
            {areaDeadline ? (
              <p className="mt-1 text-[11px] text-muted-foreground">
                {t('features.tasks.areaDeadlineHint', { date: viDate(areaDeadline) })}
              </p>
            ) : null}
            {err(errors.dueDate?.message)}
          </div>
        </div>
        <div>
          <Label className="mb-1.5 block">{t('features.tasks.materials')}</Label>
          {materials.length ? (
            <div className="flex flex-wrap gap-2">
              {materials.map((m) => {
                const checked = (watch('materialIds') ?? []).includes(m.id)
                return (
                  <div
                    key={m.id}
                    className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs transition-all ${
                      checked
                        ? 'border-brand-gold bg-brand-gold/15 font-semibold text-amber-900'
                        : 'border-border bg-card text-foreground hover:bg-muted/50'
                    }`}
                  >
                    <label className="inline-flex cursor-pointer items-center gap-1.5">
                      <input
                        type="checkbox"
                        value={m.id}
                        className="sr-only"
                        {...register('materialIds')}
                      />
                      <span>{m.name} <span className="text-[11px] opacity-75">({m.unit})</span></span>
                    </label>
                    {checked && (
                      <input
                        type="number"
                        min={0.01}
                        step="any"
                        aria-label={`${t('features.requirements.colRequired')} ${m.name}`}
                        className="tabular w-16 rounded border border-border bg-card px-1.5 py-0.5 text-right text-xs"
                        value={materialQty[m.id] ?? '1'}
                        onChange={(e) =>
                          setMaterialQty((prev) => ({ ...prev, [m.id]: e.target.value }))
                        }
                      />
                    )}
                  </div>
                )
              })}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">{t('features.tasks.materialNone')}</p>
          )}
        </div>
      </form>
    </Dialog>
  )
}
