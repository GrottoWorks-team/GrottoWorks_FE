// Dialog tạo (F2) và chỉnh sửa (F4) yêu cầu mua khi còn ở trạng thái PLANNING:
// Chọn khu vực công tác, nhập lý do chung, thêm các dòng vật tư từ catalog.
// Tự động kiểm tra số lượng thiếu hụt (Shortages API).
// Nếu quantity > shortage, bắt buộc nhập shortageOverrideReason (BA 8.6).
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Plus, Trash2, AlertTriangle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { InlineAlert } from '@/components/ui/inline-alert'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useToast } from '@/components/ui/toast'
import { ConfirmDialog } from '@/components/shared/ConfirmDialog'
import { fieldError, fieldErrorsOf, type FieldErrors } from '@/lib/apiFieldErrors'
import { useMyOfficerAreas } from '@/features/areas/api'
import { useMaterialCatalog, useWorkAreaShortages, type MaterialCatalogItemDto } from '@/features/materials/api'
import {
  useCreatePurchaseRequest,
  useUpdatePurchaseRequest,
  type PurchaseRequestDto,
  type PurchaseRequestItemInput,
} from '../api'

interface ItemRow {
  materialId: string
  requestedQuantity: number
  /** Ước tính chi phí CẢ DÒNG (VND) — tuỳ chọn; có số thì BE mới kiểm vượt dự toán (BR-32). */
  estimatedCost: string
  note: string
  shortageOverrideReason: string
}

interface PurchaseFormDialogProps {
  onClose: () => void
  initialData?: PurchaseRequestDto
}

export function PurchaseFormDialog({ onClose, initialData }: PurchaseFormDialogProps) {
  const { t } = useTranslation()
  const toast = useToast()

  // 26/11/2026: chỉ khu vực MO đang đảm nhận trong mùa đang chọn.
  const { data: areas = [] } = useMyOfficerAreas()
  const { data: catalogResult } = useMaterialCatalog({ page: 1, size: 100, status: 'ACTIVE' })
  const catalog: MaterialCatalogItemDto[] = catalogResult?.data ?? []

  const [workAreaId, setWorkAreaId] = useState<string>(initialData?.workAreaId ?? '')
  const [reason, setReason] = useState<string>(initialData?.reason ?? '')

  // Lấy danh sách shortages của khu vực được chọn để validate BA 8.6
  const { data: shortages = [] } = useWorkAreaShortages(workAreaId || undefined)
  const shortageMap = useMemo(() => {
    const map = new Map<string, number>()
    for (const s of shortages) {
      map.set(s.materialId, s.shortage)
    }
    return map
  }, [shortages])

  const [items, setItems] = useState<ItemRow[]>(() => {
    if (initialData?.items && initialData.items.length > 0) {
      return initialData.items.map((i) => ({
        materialId: i.materialId,
        requestedQuantity: i.requestedQuantity,
        estimatedCost: i.estimatedCost == null ? '' : String(i.estimatedCost),
        note: i.note ?? '',
        shortageOverrideReason: i.shortageOverrideReason ?? '',
      }))
    }
    return [
      {
        materialId: '',
        requestedQuantity: 1,
        estimatedCost: '',
        note: '',
        shortageOverrideReason: '',
      },
    ]
  })

  const create = useCreatePurchaseRequest()
  const update = useUpdatePurchaseRequest()

  // Lỗi theo trường của BE (422) + cảnh báo rời trang khi còn thay đổi chưa lưu.
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [dirty, setDirty] = useState(false)
  const [confirmDiscard, setConfirmDiscard] = useState(false)

  useEffect(() => {
    if (!dirty) return
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', handler)
    return () => window.removeEventListener('beforeunload', handler)
  }, [dirty])

  const requestClose = () => {
    if (dirty) setConfirmDiscard(true)
    else onClose()
  }

  const handleAddItem = () => {
    setDirty(true)
    setItems((prev) => [
      ...prev,
      {
        materialId: '',
        requestedQuantity: 1,
        estimatedCost: '',
        note: '',
        shortageOverrideReason: '',
      },
    ])
  }

  const handleRemoveItem = (index: number) => {
    setDirty(true)
    setItems((prev) => prev.filter((_, i) => i !== index))
  }

  const handleItemChange = (index: number, patch: Partial<ItemRow>) => {
    setDirty(true)
    setItems((prev) => {
      const next = [...prev]
      const current = { ...next[index], ...patch }

      // update item values

      next[index] = current
      return next
    })
  }

  const isValid = useMemo(() => {
    if (!initialData && !workAreaId) return false
    if (items.length === 0) return false

    for (const item of items) {
      if (!item.materialId) return false
      if (item.requestedQuantity <= 0) return false

      // 26/11/2026: chỉ xin vật tư thực sự thiếu, và không xin quá số đang thiếu
      // (không còn đường "override" điền tay).
      const maxShortage = shortageMap.get(item.materialId) ?? 0
      if (maxShortage <= 0 || item.requestedQuantity > maxShortage) return false
    }
    return true
  }, [initialData, workAreaId, items, shortageMap])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!isValid) return
    setFieldErrors({})

    const payloadItems: PurchaseRequestItemInput[] = items.map((i) => ({
      materialId: i.materialId,
      requestedQuantity: Number(i.requestedQuantity),
      // Tuỳ chọn: chỉ gửi khi có số, để BE biết request có dự toán hay không (BR-32).
      estimatedCost:
        i.estimatedCost.trim() === '' || Number.isNaN(Number(i.estimatedCost))
          ? null
          : Number(i.estimatedCost),
      note: i.note.trim() || null,
      shortageOverrideReason: null,
    }))

    try {
      if (initialData) {
        // F4: Update
        await update.mutateAsync({
          requestId: initialData.id,
          payload: {
            version: initialData.version,
            reason: reason.trim() || null,
            items: payloadItems,
          },
        })
        toast(t('features.purchases.updated'))
      } else {
        // F2: Create
        await create.mutateAsync({
          workAreaId,
          reason: reason.trim() || null,
          items: payloadItems,
        })
        toast(t('features.purchases.created'))
      }
      setDirty(false)
      onClose()
    } catch (error) {
      // 422: hiện lỗi đúng trường, GIỮ nguyên nội dung đã nhập.
      const errors = fieldErrorsOf(error)
      setFieldErrors(errors)
      if (Object.keys(errors).length === 0) {
        toast(error instanceof Error ? error.message : t('common.error'), 'alert')
      }
    }
  }

  const isSubmitting = create.isPending || update.isPending

  const estimateTotal = useMemo(
    () =>
      items.reduce((sum, item) => {
        const value = Number(item.estimatedCost)
        return item.estimatedCost.trim() !== '' && Number.isFinite(value) ? sum + value : sum
      }, 0),
    [items],
  )

  return (
    <>
    <Dialog
      open
      onClose={requestClose}
      size="lg"
      title={initialData ? t('features.purchases.editTitle') : t('features.purchases.createTitle')}
      footer={
        <>
          <Button variant="outline" onClick={requestClose}>
            {t('common.cancel')}
          </Button>
          <Button
            type="submit"
            form="purchase-request-form"
            disabled={!isValid || isSubmitting}
          >
            {t('common.save')}
          </Button>
        </>
      }
    >
      <form id="purchase-request-form" onSubmit={handleSubmit} className="space-y-4" noValidate>
        {Object.keys(fieldErrors).length > 0 && (
          <InlineAlert tone="alert" title={t('common.serverFieldErrors')}>
            <ul className="list-disc space-y-0.5 pl-4">
              {[...new Set(Object.values(fieldErrors))].map((message, index) => (
                <li key={index}>{message}</li>
              ))}
            </ul>
          </InlineAlert>
        )}
        {/* Chọn khu vực (chỉ khi tạo mới) */}
        {!initialData && (
          <div>
            <Label htmlFor="purchase-area">{t('features.purchases.selectArea')} *</Label>
            <select
              id="purchase-area"
              className="mt-1 flex h-10 w-full rounded-md border border-border bg-card px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30"
              value={workAreaId}
              onChange={(e) => {
                setDirty(true)
                setWorkAreaId(e.target.value)
              }}
              required
            >
              <option value="">{t('features.purchases.selectArea')}</option>
              {areas.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
            {fieldError(fieldErrors, 'workAreaId') ? (
              <p className="mt-1 text-xs text-destructive">{fieldError(fieldErrors, 'workAreaId')}</p>
            ) : null}
          </div>
        )}

        {/* Lý do đề nghị mua */}
        <div>
          <Label htmlFor="purchase-reason">{t('features.purchases.reasonLabel')}</Label>
          <textarea
            id="purchase-reason"
            rows={2}
            className="mt-1 w-full rounded-md border border-border bg-card px-3 py-2 text-sm text-foreground transition-colors focus-visible:outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30"
            placeholder={t('features.purchases.reasonLabel')}
            maxLength={2000}
            value={reason}
            onChange={(e) => {
              setDirty(true)
              setReason(e.target.value)
            }}
          />
          {fieldError(fieldErrors, 'reason') ? (
            <p className="mt-1 text-xs text-destructive">{fieldError(fieldErrors, 'reason')}</p>
          ) : null}
          {/* BR-27: lý do có thể nhập sau, nhưng bắt buộc phải có trước khi gửi duyệt. */}
          <p className="mt-1 text-[11px] text-muted-foreground">
            {t('features.purchases.reasonSubmitHint')}
          </p>
        </div>

        {/* Danh sách vật tư */}
        <div className="space-y-3">
          <div className="flex items-center justify-between border-b border-border pb-2">
            <Label className="font-semibold">{t('features.purchases.itemsCard')}</Label>
            <Button type="button" variant="outline" size="sm" onClick={handleAddItem}>
              <Plus className="size-3.5" />
              <span>{t('features.purchases.addItem')}</span>
            </Button>
          </div>

          <div className="space-y-4 max-h-[360px] overflow-y-auto pr-1">
            {items.map((row, index) => {
              const maxShortage = shortageMap.get(row.materialId) ?? 0
              const isOverShortage = row.requestedQuantity > maxShortage

              return (
                <div
                  key={index}
                  className="rounded-lg border border-border/70 bg-muted/20 p-3 space-y-3 relative"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-semibold text-muted-foreground">
                      #{index + 1}
                    </span>
                    {items.length > 1 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="size-7 p-0 text-destructive hover:bg-destructive/10"
                        title={t('features.purchases.removeItem')}
                        onClick={() => handleRemoveItem(index)}
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {/* Chọn vật tư từ catalog */}
                    <div className="sm:col-span-2">
                      <Label className="text-xs">{t('features.purchases.material')} *</Label>
                      <select
                        className="mt-1 flex h-9 w-full rounded-md border border-border bg-card px-2.5 py-1 text-xs text-foreground focus-visible:outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30"
                        value={row.materialId}
                        onChange={(e) => handleItemChange(index, { materialId: e.target.value })}
                        required
                      >
                        <option value="">{t('features.purchases.selectMaterial')}</option>
                        {catalog
                          .filter((m) => (shortageMap.get(m.id) ?? 0) > 0 || m.id === row.materialId)
                          .map((m) => (
                            <option key={m.id} value={m.id}>
                              [{m.code}] {m.name} ({m.unit})
                            </option>
                          ))}
                      </select>
                      {row.materialId && (
                        <p className="mt-1 text-[11px] text-muted-foreground">
                          {t('features.purchases.shortOf', {
                            n: maxShortage,
                            unit: catalog.find((c) => c.id === row.materialId)?.unit ?? '',
                          })}
                        </p>
                      )}
                    </div>

                    {/* Số lượng xin */}
                    <div>
                      <Label className="text-xs">{t('features.purchases.requestedQty')} *</Label>
                      <Input
                        type="number"
                        min={1}
                        step="any"
                        className="mt-1 h-9 text-xs"
                        value={row.requestedQuantity}
                        onChange={(e) =>
                          handleItemChange(index, { requestedQuantity: Number(e.target.value) || 0 })
                        }
                        required
                      />
                      {fieldError(
                        fieldErrors,
                        `items[${index}].requestedQuantity`,
                        `items[${index}].quantity`,
                      ) ? (
                        <p className="mt-1 text-[11px] text-destructive">
                          {fieldError(
                            fieldErrors,
                            `items[${index}].requestedQuantity`,
                            `items[${index}].quantity`,
                          )}
                        </p>
                      ) : null}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {/* Ước tính chi phí cả dòng (tuỳ chọn) — có số thì BE mới kiểm vượt dự toán */}
                    <div>
                      <Label className="text-xs">{t('features.purchases.estimatedCostLabel')}</Label>
                      <Input
                        type="number"
                        min={0}
                        step="1000"
                        className="mt-1 h-9 text-xs tabular"
                        placeholder={t('features.purchases.estimatedCostPlaceholder')}
                        value={row.estimatedCost}
                        onChange={(e) =>
                          handleItemChange(index, { estimatedCost: e.target.value })
                        }
                      />
                      {fieldError(fieldErrors, `items[${index}].estimatedCost`) ? (
                        <p className="mt-1 text-[11px] text-destructive">
                          {fieldError(fieldErrors, `items[${index}].estimatedCost`)}
                        </p>
                      ) : null}
                    </div>
                    {/* Ghi chú */}
                    <div>
                      <Label className="text-xs">{t('features.purchases.note')}</Label>
                      <Input
                        type="text"
                        maxLength={2000}
                        className="mt-1 h-9 text-xs"
                        value={row.note}
                        onChange={(e) => handleItemChange(index, { note: e.target.value })}
                      />
                    </div>
                  </div>

                  {/* 26/11/2026: không xin quá phần đang thiếu — báo lỗi rõ thay vì cho override */}
                  {isOverShortage && (
                    <div className="rounded-md border border-amber-300/60 bg-amber-50/50 p-2.5 text-xs font-medium text-amber-700 dark:border-amber-700/60 dark:bg-amber-950/20 dark:text-amber-400">
                      <div className="flex items-center gap-1.5">
                        <AlertTriangle className="size-3.5" />
                        <span>{t('features.purchases.quantityOverShortage', { n: maxShortage })}</span>
                      </div>
                    </div>
                  )}
                </div>
              )
            })}
          </div>

          {/* 27/11/2026: ước tính chi phí là TUỲ CHỌN. Có số thì BE mới bật kiểm vượt dự toán
              (BR-32) và trưởng khu mới có nút "Duyệt vượt dự toán"; bỏ trống thì không kiểm. */}
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-muted-foreground">
              {t('features.purchases.estimateOptionalHint')}
            </p>
            {estimateTotal > 0 && (
              <p className="shrink-0 text-xs font-semibold tabular text-foreground">
                {t('features.purchases.estimateTotal', { value: estimateTotal.toLocaleString('vi-VN') })}
              </p>
            )}
          </div>
        </div>
      </form>
    </Dialog>
    {confirmDiscard && (
      <ConfirmDialog
        open
        title={t('common.unsavedTitle')}
        description={t('common.unsavedWarning')}
        confirmLabel={t('common.leave')}
        onConfirm={() => {
          setConfirmDiscard(false)
          onClose()
        }}
        onClose={() => setConfirmDiscard(false)}
      />
    )}
    </>
  )
}
