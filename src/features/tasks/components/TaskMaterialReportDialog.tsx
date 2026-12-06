// Trưởng khu báo cáo vật tư dư sau khi việc đã xong (02/12/2026):
//   POST /api/v1/tasks/{taskId}/material-reports   (LEADER của khu / TNV của việc)
// MO nghiệm thu báo cáo thì phần dư mới nhập lại tồn của khu (TASK_RETURN) — không phải chuyển về kho tổng.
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
  allocationItemId: string
  materialName: string
  unit: string
  allocated: number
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
      allocationLines.map((item) => ({
        allocationItemId: item.materialAllocationItemId,
        materialName: item.materialName,
        unit: item.unit,
        allocated: item.allocatedQuantity,
        remaining: values[item.materialAllocationItemId]?.remaining ?? '',
        damaged: values[item.materialAllocationItemId]?.damaged ?? '0',
        lost: values[item.materialAllocationItemId]?.lost ?? '0',
      })),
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
  const valid = lines.length === 0 || lines.every((line) => line.remaining !== '' && Number(line.remaining) >= 0)

  const send = async () => {
    try {
      await submit.mutateAsync({
        taskId,
        note: note.trim() || null,
        items: lines.map((line) => ({
          materialAllocationItemId: line.allocationItemId,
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
              <div key={line.allocationItemId} className="rounded-md border border-border p-2">
                <p className="text-sm font-semibold">
                  {line.materialName}{' '}
                  <span className="text-xs font-normal text-muted-foreground">
                    {t('features.tasks.materialReport.allocated', {
                      quantity: `${formatQuantity(line.allocated)} ${line.unit}`,
                    })}
                  </span>
                </p>
                <div className="mt-1 grid grid-cols-3 gap-2">
                  <div>
                    <Label htmlFor={`remaining-${line.allocationItemId}`}>
                      {t('features.tasks.materialReport.remaining')}
                    </Label>
                    <Input
                      id={`remaining-${line.allocationItemId}`}
                      type="number"
                      min="0"
                      max={line.allocated}
                      step="0.01"
                      value={line.remaining}
                      onChange={(event) => patch(line.allocationItemId, 'remaining', event.target.value)}
                    />
                  </div>
                  <div>
                    <Label htmlFor={`damaged-${line.allocationItemId}`}>
                      {t('features.tasks.materialReport.damaged')}
                    </Label>
                    <Input
                      id={`damaged-${line.allocationItemId}`}
                      type="number"
                      min="0"
                      step="0.01"
                      value={line.damaged}
                      onChange={(event) => patch(line.allocationItemId, 'damaged', event.target.value)}
                    />
                  </div>
                  <div>
                    <Label htmlFor={`lost-${line.allocationItemId}`}>{t('features.tasks.materialReport.lost')}</Label>
                    <Input
                      id={`lost-${line.allocationItemId}`}
                      type="number"
                      min="0"
                      step="0.01"
                      value={line.lost}
                      onChange={(event) => patch(line.allocationItemId, 'lost', event.target.value)}
                    />
                  </div>
                </div>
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
