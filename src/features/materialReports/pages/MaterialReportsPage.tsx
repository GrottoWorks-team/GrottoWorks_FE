// Báo cáo vật tư của các việc trong khu mình phụ trách (/material-officer/material-reports).
// MO xác nhận số lượng thực tế (verify) hoặc yêu cầu TNV làm lại báo cáo.
// Bố cục/màu/cỡ chữ theo bản thiết kế Pen "Vật tư — Báo Cáo Sau Thi Công".
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useQueries } from '@tanstack/react-query'
import { CheckCircle2, ClipboardCheck, RotateCcw } from 'lucide-react'
import { PageHeader } from '@/components/shared/PageHeader'
import { DetailDialog } from '@/components/shared/DetailDialog'
import { CLICKABLE_ROW, rowActivation } from '@/components/shared/rowActivation'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useToast } from '@/components/ui/toast'
import { ApiError, api } from '@/lib/api'
import { viDateTime } from '@/lib/format'
import { cn } from '@/lib/utils'
import { useScopedAreas } from '@/features/areas/api'
import { useAuth } from '@/lib/auth'
import { mapTaskDtoToTask, type TaskDto } from '@/features/tasks/api'
import {
  useRequestMaterialReportRevision,
  useVerifyMaterialReport,
  type TaskMaterialReportDto,
} from '../api'

const TEXTAREA_CLS =
  'mt-1 w-full rounded-md border border-border bg-card px-3 py-2 text-sm text-foreground transition-colors focus-visible:outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30'
const TH = 'whitespace-nowrap font-mono text-[9px] font-semibold uppercase tracking-[1px] text-[#8C9F94]'

const PILL: Record<string, string> = {
  SUBMITTED: 'border-[#EDD9A6] bg-[#FCF3DE] text-[#9A6A0C]',
  PENDING: 'border-[#EDD9A6] bg-[#FCF3DE] text-[#9A6A0C]',
  VERIFIED: 'border-[#CBE3D2] bg-[#E9F4EC] text-[#1B6B45]',
  REVISION_REQUIRED: 'border-[#EFCFC7] bg-[#FBEDEA] text-[#A33F37]',
}

interface ReportRow extends TaskMaterialReportDto {
  areaName: string
}

export default function MaterialReportsPage() {
  const { t } = useTranslation()
  const toast = useToast()
  const { user } = useAuth()
  const { data: areas = [] } = useScopedAreas()
  const myAreas = useMemo(
    () => areas.filter((area) => area.officerId === user?.id),
    [areas, user?.id],
  )

  const taskQueries = useQueries({
    queries: myAreas.map((area) => ({
      queryKey: ['tasks', 'area', area.id],
      queryFn: async () => {
        const res = await api<{ data?: TaskDto[] } | TaskDto[]>(
          `/api/v1/work-areas/${area.id}/tasks?size=100`,
        )
        const list = Array.isArray(res) ? res : (res.data ?? [])
        return list.map(mapTaskDtoToTask).map((task) => ({ ...task, areaName: area.name }))
      },
    })),
  })

  const tasks = taskQueries.flatMap((query) => query.data ?? [])

  // 03/12/2026: lấy báo cáo cho mọi task có thể đã nộp (COMPLETED/SUBMITTED/REVISION_REQUIRED/CANCELLED)
  // để báo cáo đã duyệt / bị trả lại không biến mất khỏi màn MO.
  const reportableTasks = tasks.filter(
    (task) =>
      task.backendStatus === 'COMPLETED' ||
      task.backendStatus === 'SUBMITTED' ||
      task.backendStatus === 'REVISION_REQUIRED' ||
      task.backendStatus === 'CANCELLED',
  )

  const reportQueries = useQueries({
    queries: reportableTasks.map((task) => ({
      queryKey: ['material-reports', task.id],
      queryFn: async () => {
        const res = await api<TaskMaterialReportDto[] | { data?: TaskMaterialReportDto[] }>(
          `/api/v1/tasks/${task.id}/material-reports`,
        )
        const list = Array.isArray(res) ? res : (res.data ?? [])
        return list.map((report) => ({ ...report, areaName: task.areaName }))
      },
    })),
  })

  const rows = reportQueries
    .flatMap((query) => query.data ?? [])
    .sort((a, b) => b.reportedAt.localeCompare(a.reportedAt))
  const loading = taskQueries.some((q) => q.isPending) || reportQueries.some((q) => q.isPending)

  // 03/12/2026: lọc theo trạng thái để MO xem được cả báo cáo đã duyệt và bị trả lại.
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'SUBMITTED' | 'VERIFIED' | 'REVISION_REQUIRED'>('ALL')
  const visibleRows = rows.filter((row) => {
    if (statusFilter === 'ALL') return true
    if (statusFilter === 'SUBMITTED') return row.status === 'SUBMITTED' || row.status === 'PENDING'
    return row.status === statusFilter
  })

  const verify = useVerifyMaterialReport()
  const requestRevision = useRequestMaterialReportRevision()

  const [verifying, setVerifying] = useState<ReportRow | null>(null)
  const [quantities, setQuantities] = useState<
    Record<string, { remaining: string; damaged: string; lost: string }>
  >({})
  const [revising, setRevising] = useState<ReportRow | null>(null)
  const [revisionReason, setRevisionReason] = useState('')
  const [detailRow, setDetailRow] = useState<ReportRow | null>(null)

  const fail = (error: unknown) =>
    toast(error instanceof ApiError ? error.message : t('common.error'), 'alert')

  const openVerify = (report: ReportRow) => {
    const next: Record<string, { remaining: string; damaged: string; lost: string }> = {}
    for (const item of report.items) {
      next[item.id] = {
        remaining: String(item.reportedRemainingQuantity),
        damaged: String(item.reportedDamagedQuantity),
        lost: String(item.reportedLostQuantity),
      }
    }
    setQuantities(next)
    setVerifying(report)
  }

  // 09/12/2026: MO không được nghiệm thu quá phần vật tư còn thực sự ở hiện trường (BE cũng chặn).
  const reportableOf = (item: ReportRow['items'][number]) => item.reportableQuantity ?? item.allocatedQuantity
  const verifyError: string | null = verifying
    ? (verifying.items
        .map((item) => {
          const values = quantities[item.id]
          const numbers = [values?.remaining, values?.damaged, values?.lost].map((value) => Number(value === '' || value === undefined ? '0' : value))
          if (numbers.some((value) => !Number.isFinite(value) || value < 0)) {
            return t('features.materialReports.quantityNegative')
          }
          if (numbers[0] + numbers[1] + numbers[2] > reportableOf(item)) {
            return t('features.materialReports.quantityTooLarge', { quantity: reportableOf(item) })
          }
          return null
        })
        .find((error) => error !== null) ?? null)
    : null

  const submitVerify = async () => {
    if (!verifying) return
    try {
      await verify.mutateAsync({
        reportId: verifying.id,
        version: verifying.version,
        items: verifying.items.map((item) => ({
          reportItemId: item.id,
          remainingQuantity: Number(quantities[item.id]?.remaining ?? 0),
          damagedQuantity: Number(quantities[item.id]?.damaged ?? 0),
          lostQuantity: Number(quantities[item.id]?.lost ?? 0),
        })),
      })
      toast(t('features.materialReports.verified'))
      setVerifying(null)
    } catch (error) {
      fail(error)
    }
  }

  const submitRevision = async () => {
    if (!revising) return
    try {
      await requestRevision.mutateAsync({
        reportId: revising.id,
        version: revising.version,
        reason: revisionReason.trim(),
      })
      toast(t('features.materialReports.revisionRequested'))
      setRevising(null)
      setRevisionReason('')
    } catch (error) {
      fail(error)
    }
  }

  const statusLabel = (status: string) => {
    const key = `status.${status}`
    const label = t(key)
    return label === key ? status : label
  }

  // 03/12/2026: hiện loại việc để MO không nhầm báo cáo việc thường với việc thu dọn (DISMANTLE).
  const typeLabel = (taskType?: string) => {
    switch (taskType) {
      case 'DISMANTLE':
        return t('features.tasks.typeDismantle')
      case 'PURCHASE':
        return t('features.tasks.typePurchase')
      case 'CORRECTIVE':
        return t('features.tasks.typeCorrective')
      case 'WORK':
        return t('features.tasks.taskTypeWork', { defaultValue: 'Việc trong khu' })
      default:
        return null
    }
  }

  return (
    <div>
      <PageHeader title={t('features.materialReports.title')} sub={t('features.materialReports.sub')} />

      <section id="material-report-card" className="w-full overflow-hidden rounded-[16px] border border-[#E3EAE0] bg-white shadow-[0px_1px_2px_#06281B0A]">
        <div className="flex w-full items-center justify-between gap-3 px-4 py-[14px]">
          <span className="text-[9.5px] font-semibold uppercase tracking-[1.1px] text-[#8C9F94]">
            {t('features.materialReports.cardHead', { defaultValue: 'BÁO CÁO VẬT TƯ' })}
          </span>
          <span className="flex w-fit items-center rounded-full bg-[#F1F6EE] px-[9px] py-1 text-[10px] font-bold text-[#4F7A61]">
            {t('features.materialReports.countChip', { defaultValue: '{{count}} báo cáo', count: rows.length })}
          </span>
        </div>
        <div className="h-px w-full bg-[#ECF1E9]" />
        <div className="flex w-full flex-wrap items-center gap-[6px] px-4 py-[10px]">
          {([
            ['ALL', t('features.materialReports.filterAll', { defaultValue: 'Tất cả' })],
            ['SUBMITTED', t('status.SUBMITTED')],
            ['VERIFIED', t('status.VERIFIED')],
            ['REVISION_REQUIRED', t('status.REVISION_REQUIRED')],
          ] as const).map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setStatusFilter(value)}
              className={cn(
                'rounded-full border px-[10px] py-[4px] text-[10px] font-semibold transition-colors',
                statusFilter === value
                  ? 'border-[#0A5C36] bg-[#0A5C36] text-white'
                  : 'border-[#E3EAE0] bg-white text-[#5C7468] hover:bg-[#F4F8F1]',
              )}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="flex w-full items-center gap-3 bg-[#F7F9F5] px-4 py-[10px]">
          <span className={cn(TH, 'min-w-0 flex-1')}>{t('features.materialReports.colTask', { defaultValue: 'Nhiệm vụ' })}</span>
          <span className={cn(TH, 'w-[120px] shrink-0')}>{t('features.materialReports.reportedAt')}</span>
          <span className={cn(TH, 'w-[90px] shrink-0 text-right')}>{t('features.materialReports.lines')}</span>
          <span className={cn(TH, 'w-[130px] shrink-0')}>{t('common.status')}</span>
          <span className={cn(TH, 'w-[150px] shrink-0 text-right')}>{t('common.actions')}</span>
        </div>

        {loading ? (
          <p className="py-10 text-center font-mono text-xs text-[#8AA298]">{t('common.loading')}</p>
        ) : visibleRows.length === 0 ? (
          <div className="flex flex-col items-center gap-[9px] px-4 py-12 text-center">
            <ClipboardCheck className="size-6 text-[#C2D0C4]" aria-hidden />
            <span className="text-[12px] font-semibold text-[#7C9287]">{t('features.materialReports.empty')}</span>
            <span className="w-[380px] max-w-full text-[10px] leading-[15px] text-[#A3B4A9]">
              {t('features.materialReports.emptyHint', { defaultValue: 'Báo cáo sau thi công của tình nguyện viên sẽ xuất hiện tại đây để bạn xác nhận.' })}
            </span>
          </div>
        ) : (
          <ul className="flex w-full flex-col">
            {visibleRows.map((row) => (
              <li
                key={row.id}
                {...rowActivation(row, setDetailRow)}
                className={`flex w-full items-center gap-3 border-b border-[#F0F4EC] px-4 py-[11px] last:border-0 ${CLICKABLE_ROW}`}
              >
                <span className="flex min-w-0 flex-1 flex-col gap-[2px]">
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="truncate text-[11.5px] font-bold text-[#0B2E1F]">{row.taskName}</span>
                    {typeLabel(row.taskType) && (
                      <span
                        className={cn(
                          'shrink-0 rounded-full border px-2 py-[2px] font-mono text-[8.5px] font-semibold uppercase tracking-[0.6px]',
                          row.taskType === 'DISMANTLE'
                            ? 'border-[#EDD9A6] bg-[#FCF3DE] text-[#9A6A0C]'
                            : 'border-[#E7EEE3] bg-[#F7F9F5] text-[#6B8175]',
                        )}
                      >
                        {typeLabel(row.taskType)}
                      </span>
                    )}
                  </span>
                  <span className="truncate font-mono text-[9px] text-[#A3B4A9]">{row.areaName}</span>
                </span>
                <span className="w-[120px] shrink-0 font-mono text-[9.5px] text-[#7C9287]">
                  {viDateTime(row.reportedAt)}
                </span>
                <span className="w-[90px] shrink-0 text-right font-mono text-[11px] text-[#233A2E]">
                  {row.items.length}
                </span>
                <span className="w-[130px] shrink-0">
                  <span
                    className={cn(
                      'inline-flex items-center rounded-full border px-[9px] py-1 text-[10px] font-semibold',
                      PILL[row.status] ?? 'border-[#E4EAE0] bg-[#F3F6F1] text-[#6B8175]',
                    )}
                  >
                    {statusLabel(row.status)}
                  </span>
                </span>
                <span className="flex w-[150px] shrink-0 items-center justify-end gap-[5px]">
                  {/* 03/12/2026: BE trả `SUBMITTED` (không phải `PENDING`) — trước đây MO không thấy nút nghiệm thu. */}
                  {row.status === 'SUBMITTED' || row.status === 'PENDING' ? (
                    <>
                      <button
                        type="button"
                        onClick={() => openVerify(row)}
                        className="flex h-6 items-center gap-[4px] rounded-[7px] bg-[#0A5C36] px-2 text-[9.5px] font-bold text-white transition-colors hover:bg-[#0D7344]"
                      >
                        <CheckCircle2 className="size-[11px]" aria-hidden />
                        {t('features.materialReports.verify')}
                      </button>
                      <button
                        type="button"
                        title={t('features.materialReports.requestRevision')}
                        aria-label={t('features.materialReports.requestRevision')}
                        onClick={() => {
                          setRevisionReason('')
                          setRevising(row)
                        }}
                        className="grid size-6 place-items-center rounded-[7px] border border-[#E7EEE3] bg-white text-[#8A6412] transition-colors hover:bg-[#FCF3DE]"
                      >
                        <RotateCcw className="size-[11px]" aria-hidden />
                      </button>
                    </>
                  ) : (
                    <span className="font-mono text-[9.5px] text-[#A3B4A9]">—</span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}

        <div className="flex w-full items-center justify-between border-t border-[#ECF1E9] px-4 py-[11px]">
          <span className="text-[10.5px] text-[#96AAA0]">
            {t('features.materialReports.footNote', {
              defaultValue: 'Chỉ tính báo cáo của việc đã hoàn thành (BR-44).',
            })}
          </span>
        </div>
      </section>

      {verifying && (
        <Dialog
          closeOnBackdrop={false}
          open
          onClose={() => setVerifying(null)}
          title={t('features.materialReports.verifyTitle')}
          size="lg"
          footer={
            <>
              <Button variant="outline" onClick={() => setVerifying(null)}>
                {t('common.cancel')}
              </Button>
              <Button onClick={() => void submitVerify()} disabled={verify.isPending || verifyError !== null}>
                {t('features.materialReports.verify')}
              </Button>
            </>
          }
        >
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">{verifying.taskName}</p>
            {verifying.taskType === 'DISMANTLE' && (
              <p className="rounded-md border border-[#EDD9A6] bg-[#FCF3DE] px-3 py-2 text-xs text-[#9A6A0C]">
                {t('features.materialReports.dismantleHint')}
              </p>
            )}
            <div className="space-y-2">
              {verifying.items.map((item) => (
                <div key={item.id} className="rounded-md border border-border/60 p-2">
                  <p className="text-sm font-semibold">
                    {item.materialName} <span className="text-xs text-muted-foreground">({item.unit})</span>
                  </p>
                  <p className="mb-2 text-xs text-muted-foreground">
                    {t('features.materialReports.allocated', { n: item.allocatedQuantity })}
                    {reportableOf(item) !== item.allocatedQuantity
                      ? ` · ${t('features.materialReports.reportable', { n: reportableOf(item) })}`
                      : ''}
                  </p>
                  <div className="grid grid-cols-3 gap-2">
                    {(['remaining', 'damaged', 'lost'] as const).map((field) => (
                      <div key={field} className="space-y-1">
                        <Label htmlFor={`${item.id}-${field}`}>
                          {t(`features.materialReports.field.${field}`)}
                        </Label>
                        <Input
                          id={`${item.id}-${field}`}
                          type="number"
                          min={0}
                          max={reportableOf(item)}
                          step="0.01"
                          value={quantities[item.id]?.[field] ?? '0'}
                          onChange={(e) =>
                            setQuantities((prev) => ({
                              ...prev,
                              [item.id]: { ...prev[item.id], [field]: e.target.value },
                            }))
                          }
                        />
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
            {verifyError && <p className="text-xs font-semibold text-red-600">{verifyError}</p>}
          </div>
        </Dialog>
      )}

      {revising && (
        <Dialog
          closeOnBackdrop={false}
          open
          onClose={() => setRevising(null)}
          title={t('features.materialReports.requestRevision')}
          footer={
            <>
              <Button variant="outline" onClick={() => setRevising(null)}>
                {t('common.cancel')}
              </Button>
              <Button
                onClick={() => void submitRevision()}
                disabled={!revisionReason.trim() || requestRevision.isPending}
              >
                {t('features.materialReports.requestRevision')}
              </Button>
            </>
          }
        >
          <div className="space-y-2">
            <p className="text-sm text-muted-foreground">{revising.taskName}</p>
            <Label htmlFor="report-revision-reason">{t('features.materialReports.reason')}</Label>
            <textarea
              id="report-revision-reason"
              rows={3}
              maxLength={500}
              className={TEXTAREA_CLS}
              value={revisionReason}
              onChange={(e) => setRevisionReason(e.target.value)}
            />
          </div>
        </Dialog>
      )}

      <DetailDialog
        open={detailRow !== null}
        onClose={() => setDetailRow(null)}
        title={t('features.materialReports.detailTitle')}
        subtitle={detailRow ? `${detailRow.taskName} · ${detailRow.areaName}` : undefined}
        fields={
          detailRow
            ? [
                { label: t('features.materialReports.colTask'), value: detailRow.taskName },
                { label: t('features.materialReports.colTaskType'), value: typeLabel(detailRow.taskType) ?? '—' },
                { label: t('features.materialReports.reportedAt'), value: viDateTime(detailRow.reportedAt) },
                { label: t('common.status'), value: statusLabel(detailRow.status) },
                { label: t('features.materialReports.lines'), value: detailRow.items.length },
                { label: t('features.materialReports.noteLabel'), value: detailRow.note || '—' },
                { label: t('features.materialReports.revisionReasonLabel'), value: detailRow.revisionReason || '—' },
              ]
            : []
        }
      >
        {detailRow ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-2 py-2">{t('features.materialReports.colMaterial')}</th>
                  <th className="px-2 py-2 text-right">{t('features.materialReports.colAllocated')}</th>
                  <th className="px-2 py-2 text-right">{t('features.materialReports.field.remaining')}</th>
                  <th className="px-2 py-2 text-right">{t('features.materialReports.field.damaged')}</th>
                  <th className="px-2 py-2 text-right">{t('features.materialReports.field.lost')}</th>
                  <th className="px-2 py-2 text-right">{t('features.materialReports.colUsed')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {detailRow.items.map((item) => (
                  <tr key={item.id}>
                    <td className="px-2 py-2">
                      {item.materialName} <span className="text-xs text-muted-foreground">({item.unit})</span>
                    </td>
                    <td className="px-2 py-2 text-right font-mono tabular">{item.allocatedQuantity}</td>
                    <td className="px-2 py-2 text-right font-mono tabular">
                      {item.verifiedRemainingQuantity ?? item.reportedRemainingQuantity}
                    </td>
                    <td className="px-2 py-2 text-right font-mono tabular">
                      {item.verifiedDamagedQuantity ?? item.reportedDamagedQuantity}
                    </td>
                    <td className="px-2 py-2 text-right font-mono tabular">
                      {item.verifiedLostQuantity ?? item.reportedLostQuantity}
                    </td>
                    <td className="px-2 py-2 text-right font-mono tabular">{item.usedQuantity ?? '—'}</td>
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
