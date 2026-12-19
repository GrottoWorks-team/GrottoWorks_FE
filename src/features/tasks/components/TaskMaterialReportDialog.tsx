// Trưởng nhóm/tình nguyện viên báo cáo vật tư còn lại sau khi việc đã xong:
//   POST /api/v1/tasks/{taskId}/material-reports   (leader của task / TNV được phân công)
// MO nghiệm thu thì phần dư từ cấp phát và mua trực tiếp cho task mới nhập lại tồn khu (TASK_RETURN).
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Dialog } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { useToast } from '@/components/ui/toast'
import { formatQuantity } from '@/lib/format'
import { useSubmitMaterialReport, useTaskAllocationLines } from '@/features/materialReports/api'

interface Line {
  key: string
  materialAllocationItemId?: string
  selfPurchaseItemId?: string
  materialName: string
  unit: string
  allocated: number
  /** 09/12/2026: trần báo cáo — phần còn thực sự ở hiện trường (đã trừ dư mà nhiệm vụ xây dựng trả về). */
  reportable: number
  remaining: string
  damaged: string
  lost: string
}

export function TaskMaterialReportDialog({ taskId, onClose }: { taskId: string; onClose: () => void }) {
  const { t } = useTranslation()
  const toast = useToast()
  const submit = useSubmitMaterialReport()
  // 05/12/2026: dùng endpoint theo nhiệm vụ (`/tasks/{id}/material-allocations`) — TNV của việc đọc được.
  // 06/12/2026: việc THU DỌN nhận về toàn bộ vật tư đã phân cho công trình nên form tự phủ hết khi tháo dỡ.
  const { data: allocationLines = [], isPending } = useTaskAllocationLines(taskId)
  const [note, setNote] = useState('')

  const [values, setValues] = useState<Record<string, { remaining: string; damaged: string; lost: string }>>({})

  const lines: Line[] = useMemo(
    () =>
      allocationLines.map((item) => {
        const key = item.selfPurchaseItemId
          ? `purchase:${item.selfPurchaseItemId}`
          : `allocation:${item.materialAllocationItemId}`
        return {
          key,
          materialAllocationItemId: item.materialAllocationItemId ?? undefined,
          selfPurchaseItemId: item.selfPurchaseItemId ?? undefined,
          materialName: item.materialName,
          unit: item.unit,
          allocated: item.allocatedQuantity,
          reportable: item.reportableQuantity ?? item.allocatedQuantity,
          remaining: values[key]?.remaining ?? '',
          damaged: values[key]?.damaged ?? '0',
          lost: values[key]?.lost ?? '0',
        }
      }),
    [allocationLines, values],
  )

  const patch = (id: string, key: 'remaining' | 'damaged' | 'lost', value: string) =>
    setValues((current) => ({
      ...current,
      [id]: {
        remaining: current[id]?.remaining ?? '',
        damaged: current[id]?.damaged ?? '0',
        lost: current[id]?.lost ?? '0',
        [key]: value,
      },
    }))

  // 03/12/2026: việc thu dọn không được cấp vật tư vẫn phải nộp báo cáo trống ("không có vật tư thu hồi")
  // thì TaskExecution mới cho nghiệm thu hoàn thành.
  // 09/12/2026: chặn ngay trên form khi dư + hỏng + mất vượt số còn thực sự ở hiện trường (BE cũng chặn).
  const lineError = (line: Line): string | null => {
    const numbers = [line.remaining, line.damaged, line.lost].map((value) => Number(value === '' ? '0' : value))
    if (numbers.some((value) => !Number.isFinite(value) || value < 0)) return t('features.tasks.materialReport.quantityNegative')
    if (numbers.some((value) => value > line.reportable)) return t('features.tasks.materialReport.quantityTooLarge')
    if (numbers[0] + numbers[1] + numbers[2] > line.reportable) return t('features.tasks.materialReport.quantityTooLarge')
    return null
  }

  const firstError = lines.map(lineError).find((error) => error !== null) ?? null
  const valid = lines.length === 0 || (firstError === null && lines.every((line) => line.remaining !== ''))

  const send = async () => {
    try {
      await submit.mutateAsync({
        taskId,
        note: note.trim() || null,
        items: lines.map((line) => ({
          ...(line.selfPurchaseItemId
            ? { selfPurchaseItemId: line.selfPurchaseItemId }
            : { materialAllocationItemId: line.materialAllocationItemId }),
          remainingQuantity: Number(line.remaining || 0),
          damagedQuantity: Number(line.damaged || 0),
          lostQuantity: Number(line.lost || 0),
          note: null,
        })),
      })
      toast(t('features.tasks.materialReport.sent'))
      onClose()
    } catch (error) {
      toast(error instanceof Error ? error.message : t('common.error'), 'alert')
    }
  }

  return (
    <Dialog
      closeOnBackdrop={false}
      open
      onClose={onClose}
      size="lg"
      title={t('features.tasks.materialReport.title')}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button onClick={() => void send()} disabled={!valid || submit.isPending}>
            {t('features.tasks.materialReport.submit')}
          </Button>
        </>
      }
    >
      <div className="space-y-3 text-sm">
        <p className="text-xs text-muted-foreground">{t('features.tasks.materialReport.hint')}</p>
        {isPending ? (
          <p className="text-xs text-muted-foreground">{t('common.loading')}</p>
        ) : lines.length === 0 ? (
          <div className="space-y-3">
            <p className="rounded-md border border-border bg-muted/30 p-3 text-xs text-muted-foreground">
              {t('features.tasks.materialReport.empty')} {t('features.tasks.materialReport.emptySubmitHint')}
            </p>
            <div>
              <Label htmlFor="material-report-note">{t('features.tasks.materialReport.note')}</Label>
              <Textarea
                id="material-report-note"
                rows={2}
                value={note}
                onChange={(event) => setNote(event.target.value)}
              />
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            {lines.map((line) => (
              <div key={line.key} className="rounded-md border border-border p-2">                <p className="text-sm font-semibold">
                  {line.materialName}{' '}
                  {line.selfPurchaseItemId ? (
                    <span className="text-xs font-normal text-primary">
                      {t('features.tasks.materialReport.taskPurchased', { defaultValue: 'Mua trực tiếp cho task' })}
                    </span>
                  ) : null}
                  <span className="text-xs font-normal text-muted-foreground">
                    {t('features.tasks.materialReport.allocated', {
                      quantity: `${formatQuantity(line.allocated)} ${line.unit}`,
                    })}
                  </span>
                  {line.reportable < line.allocated && (
                    <span className="ml-1 text-xs font-normal text-[#9A6A0C]">
                      {t('features.tasks.materialReport.reportable', {
                        quantity: `${formatQuantity(line.reportable)} ${line.unit}`,
                      })}
                    </span>
                  )}
                </p>
                <div className="mt-1 grid grid-cols-3 gap-2">
                  <div>
                    <Label htmlFor={`remaining-${line.key}`}>
                      {t('features.tasks.materialReport.remaining')}
                    </Label>
                    <Input
                      id={`remaining-${line.key}`}
                      type="number"
                      min="0"
                      max={line.reportable}
                      step="0.01"
                      value={line.remaining}
                      onChange={(event) => patch(line.key, 'remaining', event.target.value)}
                    />
                  </div>
                  <div>
                    <Label htmlFor={`damaged-${line.key}`}>
                      {t('features.tasks.materialReport.damaged')}
                    </Label>
                    <Input
                      id={`damaged-${line.key}`}
                      type="number"
                      min="0"
                      max={line.reportable}
                      step="0.01"
                      value={line.damaged}
                      onChange={(event) => patch(line.key, 'damaged', event.target.value)}
                    />
                  </div>
                  <div>
                    <Label htmlFor={`lost-${line.key}`}>{t('features.tasks.materialReport.lost')}</Label>
                    <Input
                      id={`lost-${line.key}`}
                      type="number"
                      min="0"
                      max={line.reportable}
                      step="0.01"
                      value={line.lost}
                      onChange={(event) => patch(line.key, 'lost', event.target.value)}
                    />
                  </div>
                </div>
                {lineError(line) && (
                  <p className="mt-1 text-xs font-semibold text-red-600">{lineError(line)}</p>
                )}
              </div>
            ))}
            <div>
              <Label htmlFor="material-report-note">{t('features.tasks.materialReport.note')}</Label>
              <Textarea
                id="material-report-note"
                rows={2}
                value={note}
                onChange={(event) => setNote(event.target.value)}
              />
            </div>
          </div>
        )}
      </div>
    </Dialog>
  )
}
