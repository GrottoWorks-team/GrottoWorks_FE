// Màn hình chi tiết yêu cầu mua (F3: GET /api/v1/purchase-requests/{requestId})
// kèm Khối Timeline lịch sử chuyển trạng thái (F8: GET /api/v1/purchase-requests/{requestId}/history).
import { useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { AlertTriangle, ArrowLeft, CheckCircle2, Clock, Edit, Package, Send, XCircle } from 'lucide-react'
import { PurchaseFormDialog } from './PurchaseFormDialog'
import { RecordPurchaseDialog } from './RecordPurchaseDialog'
import { PurchaseSubmitDialog } from './PurchaseSubmitDialog'
import { StatusTag } from '@/components/shared/StatusTag'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { useToast } from '@/components/ui/toast'
import { useAuth } from '@/lib/auth'
import { viDateTime, viDate, formatVnd } from '@/lib/format'
import { useSeasonLocked } from '@/features/season/season-context'
import {
  usePurchaseRequest,
  usePurchaseRequestHistory,
  useApproveRequest,
  useRejectRequest,
  useApproveCostOverrun,
  type StateChangeDto,
} from '../api'
import { isOverrunPending } from '../overrun'

const TEXTAREA_CLS =
  'mt-1 w-full rounded-md border border-border bg-card px-3 py-2 text-sm text-foreground transition-colors focus-visible:outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30'

export default function PurchaseDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { t } = useTranslation()
  const toast = useToast()
  const { user } = useAuth()
  // 05/12/2026: mùa đã chốt → BE chặn sửa/gửi/duyệt/ghi nhận mua (SEASON_CLOSED).
  const seasonLocked = useSeasonLocked()

  const { data: request, isLoading, isError } = usePurchaseRequest(id)
  const { data: history = [], isLoading: historyLoading } = usePurchaseRequestHistory(id)

  const approve = useApproveRequest()
  const reject = useRejectRequest()
  const approveOverrun = useApproveCostOverrun()

  const onApproveOverrun = async (purchaseId: string, version: number) => {
    try {
      await approveOverrun.mutateAsync({ purchaseId, version })
      toast(t('features.purchases.overrunApproved'))
    } catch {
      toast(t('common.error'), 'alert')
    }
  }

  const [approveOpen, setApproveOpen] = useState(false)
  const [rejectOpen, setRejectOpen] = useState(false)
  const [decisionNote, setDecisionNote] = useState('')
  const [rejectReason, setRejectReason] = useState('')
  const [editOpen, setEditOpen] = useState(false)
  const [recordOpen, setRecordOpen] = useState(false)
  // BR-27: gửi duyệt cần lý do → mở dialog nhập/xác nhận lý do trước khi submit.
  const [submitOpen, setSubmitOpen] = useState(false)

  if (isLoading) {
    return <p className="lbl-mono p-6">{t('common.loading')}</p>
  }

  if (isError || !request) {
    return (
      <div className="space-y-4 p-6">
        <p className="text-sm text-destructive">{t('common.error')}</p>
        <Button variant="outline" onClick={() => navigate(-1)}>
          <ArrowLeft className="size-4" />
          {t('common.back')}
        </Button>
      </div>
    )
  }

  // 02/12/2026: leader khu không còn tạo nhiệm vụ đi mua; PARISH duyệt đơn, MO ghi nhận lần mua của giáo xứ.
  const isParish = user?.role === 'COMMUNITY'
  const isOfficer = user?.role === 'MATERIAL_OFFICER'

  const handleApprove = async () => {
    try {
      await approve.mutateAsync({
        requestId: request.id,
        version: request.version,
        note: decisionNote.trim() || undefined,
      })
      toast(t('features.purchases.approved', { code: request.id.slice(0, 8) }))
      setApproveOpen(false)
      setDecisionNote('')
    } catch {
      toast(t('common.error'), 'alert')
    }
  }

  const handleReject = async () => {
    if (!rejectReason.trim()) return
    try {
      await reject.mutateAsync({
        requestId: request.id,
        version: request.version,
        reason: rejectReason.trim(),
      })
      toast(t('features.purchases.rejected', { code: request.id.slice(0, 8) }))
      setRejectOpen(false)
      setRejectReason('')
    } catch {
      toast(t('common.error'), 'alert')
    }
  }

  return (
    <div>
      <button
        type="button"
        onClick={() => navigate(-1)}
        className="mb-[10px] flex items-center gap-[5px] text-[11px] font-semibold text-[#5C7468] transition-colors hover:text-[#0A5C36]"
      >
        <ArrowLeft className="size-[12px]" aria-hidden />
        {t('features.purchases.backToList')}
      </button>

      <header className="mb-[16px] flex w-full flex-wrap items-end justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-[5px]">
          <h1 className="text-[25px] font-extrabold leading-[29px] tracking-[-0.7px] text-[#0B2E1F]">
            {t('features.purchases.detailTitle')} #{request.id.slice(0, 8)}
          </h1>
          <p className="max-w-[640px] text-[11px] leading-[17px] text-[#7C9287]">
            {t('features.purchases.detailSub')}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-[8px]">
          {request.status === 'PLANNING' && isOfficer && !seasonLocked && (
            <>
              <button
                type="button"
                id="btn-edit-purchase-request"
                onClick={() => setEditOpen(true)}
                className="flex h-[38px] items-center gap-[7px] rounded-[11px] border border-[#DBE5D6] bg-white px-3 text-[12px] font-semibold text-[#2C463A] transition-colors hover:bg-[#F4F8F1]"
              >
                <Edit className="size-[13px] text-[#3F7F5B]" aria-hidden />
                {t('features.purchases.actions.edit')}
              </button>
              <button
                type="button"
                id="btn-submit-purchase-request"
                onClick={() => setSubmitOpen(true)}
                className="flex h-[38px] items-center gap-[7px] rounded-[11px] bg-[#0A5C36] px-3 text-[12px] font-bold text-white shadow-[0px_6px_14px_#0A5C362E] transition-colors hover:bg-[#0D7344] disabled:opacity-55"
              >
                <Send className="size-[13px] text-[#F2D07A]" aria-hidden />
                {t('features.purchases.actions.submit')}
              </button>
            </>
          )}

          {request.status === 'PENDING_APPROVAL' && isParish && !seasonLocked && (
            <>
              <button
                type="button"
                onClick={() => setRejectOpen(true)}
                className="flex h-[38px] items-center gap-[7px] rounded-[11px] border border-[#EFCFC7] bg-[#FBEDEA] px-3 text-[12px] font-bold text-[#A33F37] transition-colors hover:bg-[#F7DDD8]"
              >
                <XCircle className="size-[13px]" aria-hidden />
                {t('features.purchases.actions.reject')}
              </button>
              <button
                type="button"
                onClick={() => setApproveOpen(true)}
                className="flex h-[38px] items-center gap-[7px] rounded-[11px] bg-[#0A5C36] px-3 text-[12px] font-bold text-white shadow-[0px_6px_14px_#0A5C362E] transition-colors hover:bg-[#0D7344]"
              >
                <CheckCircle2 className="size-[13px] text-[#F2D07A]" aria-hidden />
                {t('features.purchases.actions.approve')}
              </button>
            </>
          )}

          {isOfficer && !seasonLocked && (request.status === 'APPROVED' || request.status === 'BUYER_ASSIGNED') && (
            <button
              type="button"
              onClick={() => setRecordOpen(true)}
              className="flex h-[38px] items-center gap-[7px] rounded-[11px] bg-[#0A5C36] px-3 text-[12px] font-bold text-white shadow-[0px_6px_14px_#0A5C362E] transition-colors hover:bg-[#0D7344]"
            >
              <Package className="size-[13px] text-[#F2D07A]" aria-hidden />
              {t('features.purchases.recordAction')}
            </button>
          )}
        </div>
      </header>

      <div className="flex w-full flex-col items-start gap-[16px] xl:flex-row">
        <div className="flex w-full min-w-0 flex-1 flex-col gap-[16px]">
          {/* THÔNG TIN CHUNG */}
          <section
            id="purchase-detail-info-card"
            className="w-full overflow-hidden rounded-[16px] border border-[#E3EAE0] bg-white shadow-[0px_1px_2px_#06281B0A]"
          >
            <div className="flex w-full items-center justify-between gap-3 px-4 py-[14px]">
              <span className="text-[9.5px] font-semibold uppercase tracking-[1.1px] text-[#8C9F94]">
                {t('features.purchases.infoCard')}
              </span>
              <StatusTag status={request.status} />
            </div>
            <div className="h-px w-full bg-[#ECF1E9]" />
            <div className="grid w-full grid-cols-1 gap-x-4 gap-y-[12px] px-4 py-[14px] sm:grid-cols-2">
              {[
                {
                  key: 'code',
                  label: t('features.purchases.code'),
                  value: <span className="font-mono text-[10px] text-[#233A2E]">#{request.id.toUpperCase()}</span>,
                },
                {
                  key: 'area',
                  label: t('features.purchases.area'),
                  value: <span className="text-[11.5px] font-semibold text-[#0B2E1F]">{request.workAreaName || '—'}</span>,
                },
                {
                  key: 'createdAt',
                  label: t('features.purchases.createdAt'),
                  value: <span className="font-mono text-[10.5px] text-[#233A2E]">{viDateTime(request.createdAt)}</span>,
                },
                {
                  key: 'version',
                  label: t('features.purchases.version'),
                  value: <span className="font-mono text-[10.5px] text-[#233A2E]">{request.version}</span>,
                },
              ].map((row) => (
                <div key={row.key} className="flex min-w-0 flex-col gap-[3px]">
                  <span className="font-mono text-[8.5px] font-semibold uppercase tracking-[1px] text-[#97AB9E]">
                    {row.label}
                  </span>
                  {row.value}
                </div>
              ))}
              <div className="flex flex-col gap-[3px] sm:col-span-2">
                <span className="font-mono text-[8.5px] font-semibold uppercase tracking-[1px] text-[#97AB9E]">
                  {t('features.purchases.reasonLabel')}
                </span>
                <p className="rounded-[9px] bg-[#F7F9F5] p-[10px] text-[11px] leading-[17px] text-[#233A2E]">
                  {request.reason || '—'}
                </p>
              </div>
              {request.decisionNote && (
                <div className="flex flex-col gap-[3px] sm:col-span-2">
                  <span className="font-mono text-[8.5px] font-semibold uppercase tracking-[1px] text-[#97AB9E]">
                    {t('features.purchases.decisionNote')}
                  </span>
                  <p className="rounded-[9px] border border-[#EDF2E9] p-[10px] text-[11px] leading-[17px] text-[#233A2E]">
                    {request.decisionNote}
                  </p>
                </div>
              )}
            </div>
          </section>

          {/* DANH SÁCH VẬT TƯ ĐỀ NGHỊ */}
          <section
            id="purchase-detail-items-card"
            className="w-full overflow-hidden rounded-[16px] border border-[#E3EAE0] bg-white shadow-[0px_1px_2px_#06281B0A]"
          >
            <div className="flex w-full items-center justify-between gap-3 px-4 py-[14px]">
              <span className="text-[9.5px] font-semibold uppercase tracking-[1.1px] text-[#8C9F94]">
                {t('features.purchases.itemsCard')}
              </span>
              <span className="flex w-fit items-center rounded-full bg-[#F1F6EE] px-[9px] py-1 text-[10px] font-bold text-[#4F7A61]">
                {t('features.purchases.itemsCount', { count: request.items?.length ?? 0 })}
              </span>
            </div>
            <div className="h-px w-full bg-[#ECF1E9]" />
            <div className="flex w-full items-center gap-3 bg-[#F7F9F5] px-4 py-[10px]">
              <span className="w-[90px] shrink-0 whitespace-nowrap font-mono text-[9px] font-semibold uppercase tracking-[1px] text-[#8C9F94]">
                {t('features.purchases.materialCode')}
              </span>
              <span className="min-w-0 flex-1 whitespace-nowrap font-mono text-[9px] font-semibold uppercase tracking-[1px] text-[#8C9F94]">
                {t('features.purchases.materialName')}
              </span>
              <span className="w-[80px] shrink-0 whitespace-nowrap text-right font-mono text-[9px] font-semibold uppercase tracking-[1px] text-[#8C9F94]">
                {t('features.purchases.requestedQty')}
              </span>
              <span className="w-[60px] shrink-0 whitespace-nowrap font-mono text-[9px] font-semibold uppercase tracking-[1px] text-[#8C9F94]">
                {t('features.purchases.unit')}
              </span>
              <span className="min-w-0 flex-1 whitespace-nowrap font-mono text-[9px] font-semibold uppercase tracking-[1px] text-[#8C9F94]">
                {t('features.purchases.shortageOverrideReason')}
              </span>
            </div>

            {request.items && request.items.length > 0 ? (
              <ul className="flex w-full flex-col">
                {request.items.map((item) => (
                  <li
                    key={item.id}
                    className="flex w-full items-center gap-3 border-b border-[#F0F4EC] px-4 py-[11px] last:border-0"
                  >
                    <span className="w-[90px] shrink-0">
                      <span className="rounded-[5px] bg-[#F3F6F1] px-[6px] py-[2px] font-mono text-[9px] font-bold text-[#52705F]">
                        {item.materialCode}
                      </span>
                    </span>
                    <span className="min-w-0 flex-1 truncate text-[11.5px] font-semibold text-[#0B2E1F]">
                      {item.materialName}
                    </span>
                    <span className="w-[80px] shrink-0 text-right font-mono text-[11px] font-bold text-[#0B2E1F]">
                      {item.requestedQuantity}
                    </span>
                    <span className="w-[60px] shrink-0 font-mono text-[10px] text-[#6B8175]">{item.unit}</span>
                    <span className="flex min-w-0 flex-1 items-start gap-1 text-[10px] text-[#8A6412]">
                      {item.shortageOverrideReason ? (
                        <>
                          <AlertTriangle className="mt-[1px] size-[10px] shrink-0" aria-hidden />
                          <span className="truncate">{item.shortageOverrideReason}</span>
                        </>
                      ) : (
                        <span className="text-[#A3B4A9]">—</span>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="py-8 text-center text-[11px] text-[#A3B4A9]">{t('features.purchases.noItems')}</p>
            )}

            <div className="flex w-full items-center justify-between gap-3 border-t border-[#ECF1E9] px-4 py-[11px]">
              <span className="text-[10.5px] text-[#96AAA0]">{t('features.purchases.estimatedCost')}</span>
              <span className="font-mono text-[12px] font-extrabold text-[#0B2E1F]">
                {t('features.purchases.estimatedTotal', {
                  defaultValue: 'Tổng dự toán {{amount}}',
                  amount: formatVnd(request.estimatedTotal.amount),
                })}
              </span>
            </div>
          </section>
        </div>

        <aside className="flex w-full shrink-0 flex-col gap-[14px] xl:w-[300px]">
          {request.purchases && request.purchases.length > 0 && (
            <section
              id="purchase-purchases-card"
              className="w-full overflow-hidden rounded-[16px] border border-[#E3EAE0] bg-white shadow-[0px_1px_2px_#06281B0A]"
            >
              <div className="flex w-full items-center justify-between gap-3 px-4 py-[14px]">
                <span className="font-mono text-[9px] font-semibold uppercase tracking-[1.1px] text-[#8C9F94]">
                  {t('features.purchases.purchasesTitle')}
                </span>
                <span className="flex w-fit items-center rounded-full bg-[#F1F6EE] px-[9px] py-1 text-[10px] font-bold text-[#4F7A61]">
                  {request.purchases.length}
                </span>
              </div>
              <div className="h-px w-full bg-[#ECF1E9]" />
              <ul className="flex w-full flex-col px-4 pb-2 pt-1">
                {request.purchases.map((purchase) => (
                  <li
                    key={purchase.id}
                    className="flex w-full flex-col gap-[3px] border-b border-[#F0F4EC] py-[9px] last:border-0"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] font-bold text-[#52705F]">
                        #{purchase.id.slice(0, 8)}
                      </span>
                      <StatusTag status={purchase.status} />
                    </div>
                    <span className="font-mono text-[9px] text-[#A3B4A9]">
                      {purchase.supplierName || '—'} · {viDate(purchase.purchaseDate)}
                    </span>
                    <span className="font-mono text-[10.5px] font-bold text-[#0B2E1F]">
                      {formatVnd(purchase.totalCost.amount)}
                    </span>
                    {isOverrunPending(request, purchase) && (
                      <div className="mt-[3px] flex items-center justify-between gap-2">
                        <span className="text-[9.5px] font-bold text-[#A33F37]">{t('features.purchases.overrun')}</span>
                        {isParish && (
                          <button
                            type="button"
                            onClick={() => onApproveOverrun(purchase.id, purchase.version)}
                            disabled={approveOverrun.isPending}
                            className="flex h-6 items-center rounded-[7px] bg-[#0A5C36] px-2 text-[9.5px] font-bold text-white disabled:opacity-55"
                          >
                            {t('features.purchases.approveOverrun')}
                          </button>
                        )}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section
            id="purchase-history-timeline-card"
            className="w-full overflow-hidden rounded-[16px] border border-[#E3EAE0] bg-white shadow-[0px_1px_2px_#06281B0A]"
          >
            <div className="flex w-full items-center justify-between gap-3 px-4 py-[14px]">
              <span className="font-mono text-[9px] font-semibold uppercase tracking-[1.1px] text-[#8C9F94]">
                {t('features.purchases.historyCard')}
              </span>
              <span className="flex w-fit items-center rounded-full bg-[#F1F6EE] px-[9px] py-1 text-[10px] font-bold text-[#4F7A61]">
                {history.length}
              </span>
            </div>
            <div className="h-px w-full bg-[#ECF1E9]" />

            {historyLoading ? (
              <p className="py-6 text-center font-mono text-[10px] text-[#8AA298]">{t('common.loading')}</p>
            ) : history.length === 0 ? (
              <p className="px-4 py-6 text-center text-[10.5px] text-[#A3B4A9]">{t('features.purchases.noHistory')}</p>
            ) : (
              <ul className="flex w-full flex-col px-4 pb-3 pt-2">
                {history.map((change: StateChangeDto, idx: number) => (
                  <li
                    key={idx}
                    className="flex w-full gap-[9px] border-b border-[#F0F4EC] py-[9px] last:border-0"
                  >
                    <span className="mt-[4px] grid size-[7px] shrink-0 place-items-center rounded-full bg-[#12805A]" />
                    <div className="flex min-w-0 flex-1 flex-col gap-[3px]">
                      <span className="flex flex-wrap items-center gap-[4px]">
                        {change.fromStatus ? (
                          <>
                            <StatusTag status={change.fromStatus} />
                            <span className="text-[9px] text-[#A3B4A9]">→</span>
                          </>
                        ) : (
                          <span className="rounded bg-[#F3F6F1] px-[5px] py-[1px] font-mono text-[8.5px] uppercase text-[#6B8175]">
                            {t('features.purchases.history.initial')}
                          </span>
                        )}
                        <StatusTag status={change.toStatus} />
                      </span>
                      <span className="flex items-center gap-[4px] font-mono text-[9px] text-[#A3B4A9]">
                        <Clock className="size-[9px]" aria-hidden />
                        {viDateTime(change.changedAt)}
                      </span>
                      {change.note && (
                        <p className="rounded-[6px] bg-[#F7F9F5] p-[6px] text-[10px] leading-[15px] text-[#233A2E]">
                          {change.note}
                        </p>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </aside>
      </div>

      {/* Dialog Duyệt F6 */}
      {approveOpen && (
        <Dialog
          open
          onClose={() => setApproveOpen(false)}
          title={t('features.purchases.approveTitle', { code: request.id.slice(0, 8) })}
          footer={
            <>
              <Button variant="outline" onClick={() => setApproveOpen(false)}>
                {t('common.cancel')}
              </Button>
              <Button disabled={approve.isPending} onClick={() => void handleApprove()}>
                {t('common.confirm')}
              </Button>
            </>
          }
        >
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">{t('features.purchases.approveConfirm')}</p>
            <div>
              <Label htmlFor="approve-note">{t('features.purchases.decisionNote')}</Label>
              <textarea
                id="approve-note"
                rows={3}
                className={TEXTAREA_CLS}
                placeholder={t('features.purchases.approveNotePlaceholder')}
                maxLength={500}
                value={decisionNote}
                onChange={(e) => setDecisionNote(e.target.value)}
              />
            </div>
          </div>
        </Dialog>
      )}

{/* Dialog Ghi nhận mua (MO) */}
      {recordOpen && <RecordPurchaseDialog request={request} onClose={() => setRecordOpen(false)} />}

      {/* Dialog Chỉnh sửa F4 */}
      {editOpen && (
        <PurchaseFormDialog
          initialData={request}
          onClose={() => setEditOpen(false)}
        />
      )}

      {/* Dialog Từ chối F7 */}
      {rejectOpen && (
        <Dialog
          open
          onClose={() => setRejectOpen(false)}
          title={t('features.purchases.rejectTitle', { code: request.id.slice(0, 8) })}
          footer={
            <>
              <Button variant="outline" onClick={() => setRejectOpen(false)}>
                {t('common.cancel')}
              </Button>
              <Button
                variant="destructive"
                disabled={!rejectReason.trim() || reject.isPending}
                onClick={() => void handleReject()}
              >
                {t('features.purchases.reject')}
              </Button>
            </>
          }
        >
          <div className="space-y-3">
            <Label htmlFor="reject-reason">{t('features.purchases.reason')} *</Label>
            <textarea
              id="reject-reason"
              rows={3}
              className={TEXTAREA_CLS}
              placeholder={t('features.purchases.rejectReasonPlaceholder')}
              maxLength={500}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
            />
            {!rejectReason.trim() && (
              <p className="text-xs text-destructive">{t('features.purchases.reasonRequired')}</p>
            )}
            <p className="text-right text-[11px] text-muted-foreground">
              {rejectReason.length}/500
            </p>
          </div>
        </Dialog>
      )}

      {/* Dialog Gửi duyệt F5 — BR-27 bắt buộc có lý do */}
      {submitOpen && (
        <PurchaseSubmitDialog request={request} onClose={() => setSubmitOpen(false)} />
      )}
    </div>
  )
}
