// Phân bổ vật tư (route /material-officer/allocations): tạo phiếu cấp phát từ kho
// của một khu vực (`MaterialAllocation`). Số khả dụng = `unallocated` lấy từ
// GET /api/v1/inventory; BE kiểm tra lại trong transaction và trả 409 nếu vượt.
// Bố cục/màu/cỡ chữ theo bản thiết kế Pen "Vật tư — Phân Bổ".
import { useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useTranslation } from 'react-i18next'
import { ArrowRight, Boxes, FileDown, Layers, Package, Plus, Trash2 } from 'lucide-react'
import { PageHeader } from '@/components/shared/PageHeader'
import { EmptyState } from '@/components/shared/EmptyState'
import { DetailDialog } from '@/components/shared/DetailDialog'
import { CLICKABLE_ROW, rowActivation } from '@/components/shared/rowActivation'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useToast } from '@/components/ui/toast'
import { useScopedAreas } from '@/features/areas/api'
import { useInventory, useMaterials } from '@/features/materials/api'
import { useTasks } from '@/features/tasks/api'
import { useUsers } from '@/features/users/api'
import { useAuth } from '@/lib/auth'
import { exportCsv } from '@/lib/csv'
import { formatQuantity, viDate } from '@/lib/format'
import { cn } from '@/lib/utils'
import { useAllocations, useCreateAllocation } from '../api'
import { useSeasonLocked } from '@/features/season/season-context'

const CARD =
  'w-full overflow-hidden rounded-[16px] border border-[#E3EAE0] bg-white shadow-[0px_1px_2px_#06281B0A]'
const TH = 'whitespace-nowrap font-mono text-[9px] font-semibold uppercase tracking-[1px] text-[#8C9F94]'
const FIELD =
  'mt-1 flex h-8 w-full rounded-[9px] border border-[#DBE5D6] bg-[#F7F9F5] px-2 text-[11px] text-[#2C463A] focus-visible:outline-none focus-visible:border-[#0A5C36] disabled:opacity-60'

type FormData = {
  workAreaId: string
  targetType: 'AREA' | 'TASK'
  taskId: string
}

interface AllocationRow {
  key: string
  allocationId: string
  materialId: string
  materialName: string
  unit: string
  qty: number
  areaName: string
  taskName?: string
  date: string
  allocatedBy: string
}

export default function AllocationPage() {
  const { t } = useTranslation()
  const toast = useToast()
  const { user } = useAuth()
  const { data: areas = [], isPending: areasPending } = useScopedAreas()
  const { data: users = [] } = useUsers()
  const { data: allocations = [], isPending } = useAllocations()
  const create = useCreateAllocation()
  // 05/12/2026: mùa đã chốt → BE chặn tạo phiếu phân bổ (SEASON_CLOSED).
  const seasonLocked = useSeasonLocked()

  // Officer: chỉ khu mình phụ trách vật tư; role khác thấy mọi khu trong scope.
  const isOfficer = user?.role === 'MATERIAL_OFFICER'
  const myAreas = useMemo(
    () => (isOfficer ? areas.filter((a) => a.officerId === user.id) : areas),
    [areas, isOfficer, user],
  )
  // 26/11/2026: một phiếu cấp NHIỀU dòng vật tư cùng lúc (BE đã nhận `items[]`).
  const [lines, setLines] = useState<Array<{ materialId: string; qty: string }>>([
    { materialId: '', qty: '' },
  ])
  const [detailAllocationId, setDetailAllocationId] = useState<string | null>(null)
  const addLine = () => setLines((prev) => [...prev, { materialId: '', qty: '' }])
  const removeLine = (index: number) => setLines((prev) => prev.filter((_, i) => i !== index))
  const updateLine = (index: number, patch: Partial<{ materialId: string; qty: string }>) =>
    setLines((prev) => prev.map((line, i) => (i === index ? { ...line, ...patch } : line)))

  const schema = useMemo(
    () =>
      z.object({
        workAreaId: z.string().min(1, 'features.allocations.areaRequired'),
        // 26/11/2026: MO chỉ cấp phát cho nhiệm vụ (không còn cấp cho khu vực).
        taskId: z.string().min(1, 'features.allocations.taskRequired'),
      }),
    [],
  )

  const {
    register,
    handleSubmit,
    watch,
    resetField,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { workAreaId: '', taskId: '' },
  })

  const workAreaId = watch('workAreaId')

  // BE chỉ nhận `size` ≤ 100 (`INVALID_PAGE_SIZE`) → lọc tồn kho theo khu vực đang chọn.
  const { data: inventoryPage } = useInventory({
    workAreaId: workAreaId || undefined,
    size: 100,
  })
  const stock = useMemo(() => inventoryPage?.data ?? [], [inventoryPage])

  const { data: tasks = [] } = useTasks(workAreaId || undefined)
  // Danh mục vật tư của khu → dịch `task.materialRequirements` sang tên/đơn vị.
  const { data: areaMaterials = [] } = useMaterials(workAreaId || undefined)
  const selectedTaskId = watch('taskId')
  const selectedTask = tasks.find((task) => task.id === selectedTaskId)
  // Đã cấp cho việc này (mọi phiếu) → tính phần nhu cầu còn lại.
  const { data: taskAllocations = [] } = useAllocations(
    selectedTaskId ? { taskId: selectedTaskId } : undefined,
    Boolean(selectedTaskId),
  )
  const allocatedByMaterial = useMemo(() => {
    const map = new Map<string, number>()
    for (const allocation of taskAllocations) {
      for (const item of allocation.items) {
        map.set(item.materialId, (map.get(item.materialId) ?? 0) + item.allocatedQuantity)
      }
    }
    return map
  }, [taskAllocations])
  const areaStock = useMemo(
    () => stock.filter((row) => row.workAreaId === workAreaId && row.unallocated > 0),
    [stock, workAreaId],
  )
  const remainingNeedFor = (materialId: string): number | undefined => {
    const requirement = selectedTask?.materialRequirements?.find((row) => row.materialId === materialId)
    if (!requirement) return undefined
    return Math.max(0, requirement.requiredQuantity - (allocatedByMaterial.get(materialId) ?? 0))
  }

  const onSubmit = async (data: FormData) => {
    const filled = lines.filter((line) => line.materialId && Number(line.qty) > 0)
    if (!filled.length) {
      toast(t('features.allocations.lineRequired'), 'alert')
      return
    }
    if (new Set(filled.map((line) => line.materialId)).size !== filled.length) {
      toast(t('features.allocations.duplicateMaterial'), 'alert')
      return
    }
    for (const line of filled) {
      const stockRow = areaStock.find((row) => row.materialId === line.materialId)
      if (!stockRow || Number(line.qty) > stockRow.unallocated) {
        toast(t('features.allocations.qtyExceeds'), 'alert')
        return
      }
      const need = remainingNeedFor(line.materialId)
      if (need !== undefined && Number(line.qty) > need) {
        toast(t('features.allocations.qtyExceedsTaskNeed'), 'alert')
        return
      }
    }
    try {
      await create.mutateAsync({
        workAreaId: data.workAreaId,
        taskId: data.taskId,
        items: filled.map((line) => ({ materialId: line.materialId, quantity: Number(line.qty) })),
      })
      toast(t('features.allocations.createdMulti', { count: filled.length }))
      setLines([{ materialId: '', qty: '' }])
    } catch {
      toast(t('common.error'), 'alert')
    }
  }

  const err = (msg?: string) =>
    msg ? <p className="mt-1 text-[10px] font-semibold text-[#B4483F]">{t(msg)}</p> : null

  const rows = useMemo<AllocationRow[]>(
    () =>
      allocations.flatMap((allocation) =>
        allocation.items.map((item) => ({
          key: `${allocation.id}:${item.materialId}`,
          allocationId: allocation.id,
          materialId: item.materialId,
          materialName: item.materialName,
          unit: item.unit,
          qty: item.allocatedQuantity,
          areaName: allocation.workAreaName,
          taskName: allocation.taskName,
          date: allocation.allocationDate,
          allocatedBy: allocation.allocatedBy,
        })),
      ),
    [allocations],
  )

  // 08/12/2026: bấm một dòng để xem đủ phiếu cấp phát (mọi dòng vật tư, người cấp, ghi chú).
  const detailAllocation = useMemo(
    () => allocations.find((allocation) => allocation.id === detailAllocationId) ?? null,
    [allocations, detailAllocationId],
  )

  // 07/12/2026: "tổng số lượng" cộng lẫn bao/tấm/mét/cuộn là con số vô nghĩa (float còn ra
  // 419.9000000000001) → đếm theo MẶT HÀNG, số lượng chính xác nằm ở từng dòng.
  const allocatedMaterialCount = useMemo(
    () => new Set(rows.map((row) => row.materialId)).size,
    [rows],
  )
  const activeStockCount = useMemo(
    () => stock.filter((row) => row.unallocated > 0).length,
    [stock],
  )

  const onExport = () => {
    exportCsv(
      'phan-bo-vat-tu.csv',
      rows.map((r) => ({
        [t('features.allocations.material')]: `${r.materialName} (${r.unit})`,
        [t('features.allocations.qty')]: r.qty,
        [t('features.allocations.target')]: r.taskName ?? r.areaName,
        [t('features.allocations.date')]: viDate(r.date.slice(0, 10)),
        [t('features.allocations.by')]: users.find((u) => u.id === r.allocatedBy)?.name ?? '—',
      })),
    )
    toast(t('features.materials.exported'))
  }

  if (areasPending) return <p className="lbl-mono">{t('common.loading')}</p>
  if (isOfficer && !myAreas.length) return <EmptyState text={t('features.allocations.noArea')} />

  const stats = [
    {
      key: 'count',
      icon: Layers,
      label: t('features.allocations.statCount'),
      value: rows.length,
      unit: t('features.allocations.statCountUnit'),
      hint: t('features.allocations.statCountHint', { defaultValue: 'Trong mùa hiện tại' }),
    },
    {
      key: 'qty',
      icon: Package,
      label: t('features.allocations.statQty'),
      value: allocatedMaterialCount,
      unit: t('features.allocations.statQtyUnit'),
      hint: t('features.allocations.statQtyHint', { defaultValue: 'Đếm theo mặt hàng, không cộng lẫn đơn vị' }),
    },
    {
      key: 'stock',
      icon: Boxes,
      label: t('features.allocations.statStock'),
      value: activeStockCount,
      unit: t('features.allocations.statStockUnit'),
      hint: t('features.allocations.statStockHint', { defaultValue: 'Còn hàng chưa cấp' }),
    },
  ]

  return (
    <div>
      <PageHeader
        title={t('features.allocations.title')}
        sub={t('features.allocations.sub')}
        actions={
          <button
            type="button"
            onClick={onExport}
            disabled={!rows.length}
            className="flex h-[38px] items-center gap-[7px] rounded-[11px] border border-[#DBE5D6] bg-white px-3 text-[12px] font-semibold text-[#2C463A] transition-colors hover:bg-[#F4F8F1] disabled:opacity-55"
          >
            <FileDown className="size-[13px] text-[#3F7F5B]" aria-hidden />
            {t('features.materials.export')}
          </button>
        }
      />

      <div className="grid w-full gap-[14px] sm:grid-cols-3">
        {stats.map(({ key, icon: Icon, label, value, unit, hint }) => (
          <section
            key={key}
            className="flex w-full flex-col gap-[9px] rounded-[16px] border border-[#E3EAE0] bg-white p-[15px] shadow-[0px_1px_2px_#06281B0A]"
          >
            <div className="flex w-full items-center justify-between gap-2">
              <span className="grid size-[26px] shrink-0 place-items-center rounded-[8px] bg-[#EDF4EA]">
                <Icon className="size-[13px] text-[#3F7F5B]" aria-hidden />
              </span>
              <span className="min-w-0 flex-1 text-right font-mono text-[8.5px] font-semibold uppercase leading-[13px] tracking-[1px] text-[#97AB9E]">
                {label}
              </span>
            </div>
            <span className="flex items-baseline gap-[5px]">
              <span className="font-mono text-[28px] font-extrabold leading-[28px] tracking-[-1px] text-[#0B2E1F]">
                {value}
              </span>
              <span className="font-mono text-[10px] text-[#96AAA0]">{unit}</span>
            </span>
            <span className="w-full text-[10.5px] leading-[15px] text-[#8AA298]">{hint}</span>
          </section>
        ))}
      </div>

      <div className="mt-[16px] flex w-full flex-col items-start gap-[16px] xl:flex-row">
        <section id="allocation-history-card" className={cn(CARD, 'min-w-0 flex-1')}>
          <div className="flex w-full items-center justify-between gap-3 px-4 py-[14px]">
            <span className="text-[9.5px] font-semibold uppercase tracking-[1.1px] text-[#8C9F94]">
              {t('features.allocations.historyHead', { defaultValue: 'Lịch sử phân bổ' })}
            </span>
            <span className="flex w-fit items-center rounded-full bg-[#F1F6EE] px-[9px] py-1 text-[10px] font-bold text-[#4F7A61]">
              {t('features.allocations.historyChip', {
                defaultValue: '{{count}} lượt',
                count: rows.length,
              })}
            </span>
          </div>
          <div className="h-px w-full bg-[#ECF1E9]" />
          <div className="flex w-full items-center gap-3 bg-[#F7F9F5] px-4 py-[10px]">
            <span className={cn(TH, 'min-w-0 flex-1')}>{t('features.allocations.material')}</span>
            <span className={cn(TH, 'w-[90px] shrink-0 text-right')}>{t('features.allocations.qty')}</span>
            <span className={cn(TH, 'min-w-0 flex-1')}>{t('features.allocations.target')}</span>
            <span className={cn(TH, 'w-[100px] shrink-0')}>{t('features.allocations.date')}</span>
            <span className={cn(TH, 'w-[130px] shrink-0')}>{t('features.allocations.by')}</span>
          </div>

          {isPending ? (
            <p className="py-10 text-center font-mono text-xs text-[#8AA298]">{t('common.loading')}</p>
          ) : rows.length === 0 ? (
            <div className="flex flex-col items-center gap-[9px] px-4 py-12 text-center">
              <Layers className="size-6 text-[#C2D0C4]" aria-hidden />
              <span className="text-[12px] font-semibold text-[#7C9287]">{t('features.allocations.empty')}</span>
              <span className="w-[360px] max-w-full text-[10px] leading-[15px] text-[#A3B4A9]">
                {t('features.allocations.emptyHint', {
                  defaultValue: 'Phiếu phân bổ vật tư về nhiệm vụ sẽ xuất hiện tại đây.',
                })}
              </span>
            </div>
          ) : (
            <ul className="flex w-full flex-col">
              {rows.map((r) => (
                <li
                  key={r.key}
                  {...rowActivation(r, (row) => setDetailAllocationId(row.allocationId))}
                  className={`flex w-full items-center gap-3 border-b border-[#F0F4EC] px-4 py-[11px] last:border-0 ${CLICKABLE_ROW}`}
                >
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-[11.5px] font-bold text-[#0B2E1F]">{r.materialName}</span>
                    <span className="font-mono text-[9px] text-[#A3B4A9]">{r.unit}</span>
                  </span>
                  <span className="w-[90px] shrink-0 text-right font-mono text-[11px] font-bold text-[#0B2E1F]">
                    {formatQuantity(r.qty)}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-[11px] text-[#233A2E]">{r.taskName ?? r.areaName}</span>
                    {r.taskName && (
                      <span className="truncate font-mono text-[9px] text-[#A3B4A9]">{r.areaName}</span>
                    )}
                  </span>
                  <span className="w-[100px] shrink-0 font-mono text-[9.5px] text-[#7C9287]">
                    {viDate(r.date.slice(0, 10))}
                  </span>
                  <span className="w-[130px] shrink-0 truncate text-[10.5px] text-[#5C7468]">
                    {users.find((u) => u.id === r.allocatedBy)?.name ?? '—'}
                  </span>
                </li>
              ))}
            </ul>
          )}

          <div className="flex w-full items-center justify-between border-t border-[#ECF1E9] px-4 py-[11px]">
            <span className="text-[10.5px] text-[#96AAA0]">
              {t('features.allocations.historyFoot', {
                defaultValue: 'Số khả dụng trừ ngay khi phiếu được tạo.',
              })}
            </span>
          </div>
        </section>

        <aside className="flex w-full shrink-0 flex-col gap-[14px] xl:w-[300px]">
          <section className="w-full overflow-hidden rounded-[16px] border border-[#E3EAE0] bg-white shadow-[0px_1px_2px_#06281B0A]">
            <div className="flex w-full items-center justify-between gap-3 px-4 py-[14px]">
              <span className="font-mono text-[9px] font-semibold uppercase tracking-[1.1px] text-[#8C9F94]">
                {t('features.allocations.formTitle')}
              </span>
            </div>
            <div className="h-px w-full bg-[#ECF1E9]" />

            <form id="allocation-form" onSubmit={handleSubmit(onSubmit)} className="px-4 py-[12px]" noValidate>
              <div>
                <Label htmlFor="allocation-area" className="font-mono text-[9px] uppercase tracking-[1px] text-[#8C9F94]">
                  {t('features.allocations.area')}
                </Label>
                <select
                  id="allocation-area"
                  className={FIELD}
                  {...register('workAreaId', {
                    onChange: () => {
                      resetField('taskId')
                      setLines([{ materialId: '', qty: '' }])
                    },
                  })}
                >
                  <option value="">{t('features.tasks.selectPlaceholder')}</option>
                  {myAreas.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
                {isOfficer && (
                  <p className="mt-1 text-[9.5px] leading-[14px] text-[#A3B4A9]">
                    {t('features.allocations.onlyMyAreas')}.
                  </p>
                )}
                {err(errors.workAreaId?.message)}
              </div>

              <div className="mt-[10px]">
                <Label htmlFor="allocation-task" className="font-mono text-[9px] uppercase tracking-[1px] text-[#8C9F94]">
                  {t('features.allocations.task')}
                </Label>
                <select id="allocation-task" className={FIELD} {...register('taskId')} disabled={!workAreaId}>
                  <option value="">{t('features.tasks.selectPlaceholder')}</option>
                  {tasks.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.title}
                    </option>
                  ))}
                </select>
                {workAreaId && tasks.length === 0 && (
                  <p className="mt-1 text-[9.5px] font-semibold text-[#8A6412]">
                    {t('features.allocations.taskEmpty')}
                  </p>
                )}
                {err(errors.taskId?.message)}
              </div>

              <div className="mt-[10px]">
                <div className="flex items-center justify-between gap-2">
                  <Label className="font-mono text-[9px] uppercase tracking-[1px] text-[#8C9F94]">
                    {t('features.allocations.materials')}
                  </Label>
                  <button
                    type="button"
                    onClick={addLine}
                    disabled={!workAreaId}
                    className="flex h-[22px] items-center gap-[3px] rounded-[7px] border border-[#DBE5D6] bg-white px-[7px] text-[9.5px] font-bold text-[#0A5C36] transition-colors hover:bg-[#F4F8F1] disabled:opacity-50"
                  >
                    <Plus className="size-[10px]" aria-hidden />
                    {t('features.allocations.addLine')}
                  </button>
                </div>

                {workAreaId && areaStock.length === 0 && (
                  <p className="mt-1 text-[9.5px] font-semibold text-[#8A6412]">
                    {t('features.allocations.materialEmpty')}
                  </p>
                )}

                <div className="mt-1 flex flex-col gap-[8px]">
                  {lines.map((line, index) => {
                    const stockRow = areaStock.find((row) => row.materialId === line.materialId)
                    const need = line.materialId ? remainingNeedFor(line.materialId) : undefined
                    const requirement = line.materialId
                      ? selectedTask?.materialRequirements?.find((row) => row.materialId === line.materialId)
                      : undefined
                    return (
                      <div key={index} className="rounded-[9px] border border-[#EDF2E9] bg-[#FBFDF9] p-[8px]">
                        <div className="flex items-center gap-[6px]">
                          <select
                            aria-label={t('features.allocations.material')}
                            className="flex h-8 min-w-0 flex-1 rounded-[8px] border border-[#DBE5D6] bg-white px-2 text-[10.5px] text-[#2C463A] focus-visible:outline-none focus-visible:border-[#0A5C36]"
                            value={line.materialId}
                            disabled={!workAreaId}
                            onChange={(event) => updateLine(index, { materialId: event.target.value })}
                          >
                            <option value="">{t('features.tasks.selectPlaceholder')}</option>
                            {areaStock.map((row) => (
                              <option
                                key={row.materialId}
                                value={row.materialId}
                                disabled={lines.some((other, i) => i !== index && other.materialId === row.materialId)}
                              >
                                {row.materialName} ({row.unit})
                              </option>
                            ))}
                          </select>
                          <Input
                            aria-label={t('features.allocations.qty')}
                            type="number"
                            min={1}
                            step={1}
                            className="h-8 w-[64px] shrink-0 rounded-[8px] border-[#DBE5D6] bg-white text-[10.5px]"
                            max={need === undefined ? stockRow?.unallocated : Math.min(stockRow?.unallocated ?? need, need)}
                            value={line.qty}
                            onChange={(event) => updateLine(index, { qty: event.target.value })}
                          />
                          <button
                            type="button"
                            onClick={() => removeLine(index)}
                            disabled={lines.length === 1}
                            aria-label={t('common.delete')}
                            className="grid size-6 shrink-0 place-items-center rounded-[7px] text-[#A33F37] transition-colors hover:bg-[#FBEDEA] disabled:opacity-35"
                          >
                            <Trash2 className="size-[11px]" aria-hidden />
                          </button>
                        </div>
                        {stockRow && (
                          <p className="mt-1 font-mono text-[9px] text-[#3F7F5B]">
                            {t('features.allocations.available', { n: formatQuantity(stockRow.unallocated) })}
                          </p>
                        )}
                        {need !== undefined && (
                          <p
                            className={cn(
                              'mt-1 font-mono text-[9px]',
                              need === 0 ? 'font-bold text-[#A33F37]' : 'text-[#A3B4A9]',
                            )}
                          >
                            {t('features.allocations.taskNeedRemaining', {
                              n: formatQuantity(need),
                              required: formatQuantity(requirement?.requiredQuantity ?? 0),
                            })}
                          </p>
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>

              {/* LEADER khai báo vật tư khi tạo/sửa việc → MO xem tại đây để biết cần cấp gì. */}
              {selectedTask && (
                <div className="mt-[10px] rounded-[9px] border border-[#EDF2E9] bg-[#F7F9F5] p-[8px]">
                  <p className="font-mono text-[8.5px] font-semibold uppercase tracking-[1px] text-[#8C9F94]">
                    {t('features.allocations.taskMaterials')}
                  </p>
                  {selectedTask.materialRequirements?.length ? (
                    <ul className="mt-1 flex flex-col gap-[4px]">
                      {selectedTask.materialRequirements.map((row) => {
                        const material = areaMaterials.find((m) => m.id === row.materialId)
                        const inStock = stock.find(
                          (s) => s.workAreaId === workAreaId && s.materialId === row.materialId,
                        )
                        const allocated = allocatedByMaterial.get(row.materialId) ?? 0
                        return (
                          <li key={row.materialId} className="flex items-center justify-between gap-2">
                            <span className="truncate text-[10px] text-[#233A2E]">
                              {material?.name ?? row.materialId}
                              <span className="font-mono text-[9px] text-[#A3B4A9]"> ×{formatQuantity(row.requiredQuantity)}</span>
                            </span>
                            <span className="shrink-0 font-mono text-[9px] text-[#7C9287]">
                              {allocated > 0
                                ? t('features.allocations.taskAllocated', {
                                    allocated: formatQuantity(allocated),
                                    required: formatQuantity(row.requiredQuantity),
                                  })
                                : inStock
                                  ? t('features.allocations.available', { n: formatQuantity(inStock.unallocated) })
                                  : '—'}
                            </span>
                          </li>
                        )
                      })}
                    </ul>
                  ) : (
                    <p className="mt-1 text-[9.5px] text-[#A3B4A9]">
                      {t('features.allocations.taskMaterialsEmpty')}
                    </p>
                  )}
                </div>
              )}

              <button
                type="submit"
                disabled={isSubmitting || !workAreaId || !selectedTaskId || seasonLocked}
                className="mt-[12px] flex h-[34px] w-full items-center justify-center gap-[6px] rounded-[10px] bg-[#0A5C36] text-[11.5px] font-bold text-white shadow-[0px_6px_14px_#0A5C362E] transition-colors hover:bg-[#0D7344] disabled:opacity-50"
              >
                <ArrowRight className="size-[13px] text-[#F2D07A]" aria-hidden />
                {t('features.allocations.create')}
              </button>
            </form>
          </section>
        </aside>
      </div>

      <DetailDialog
        open={detailAllocationId !== null}
        onClose={() => setDetailAllocationId(null)}
        title={t('features.allocations.detailTitle')}
        subtitle={detailAllocation?.taskName ?? detailAllocation?.workAreaName}
        fields={
          detailAllocation
            ? [
                { label: t('features.allocations.area'), value: detailAllocation.workAreaName },
                { label: t('features.allocations.task'), value: detailAllocation.taskName || '—' },
                { label: t('features.allocations.date'), value: viDate(detailAllocation.allocationDate.slice(0, 10)) },
                {
                  label: t('features.allocations.by'),
                  value: users.find((user) => user.id === detailAllocation.allocatedBy)?.name ?? '—',
                },
                { label: t('features.allocations.note'), value: detailAllocation.note || '—' },
              ]
            : []
        }
      >
        {detailAllocation ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-2 py-2">{t('features.allocations.material')}</th>
                  <th className="px-2 py-2 text-right">{t('features.allocations.qty')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {detailAllocation.items.map((item) => (
                  <tr key={item.id}>
                    <td className="px-2 py-2">{item.materialName || item.materialCode}</td>
                    <td className="px-2 py-2 text-right font-mono tabular">
                      {formatQuantity(item.allocatedQuantity)} {item.unit}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </DetailDialog>
    </div>
  )
}
