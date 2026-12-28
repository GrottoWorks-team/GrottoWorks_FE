// Yêu cầu mua của khu officer phụ trách (route /material-officer/purchases):
// DataTable đề nghị mua kết nối GET /api/v1/purchase-requests (F1),
// hỗ trợ tạo yêu cầu (F2), xem chi tiết (F3+F8), sửa khi còn PLANNING (F4), gửi duyệt (F5).
// Bố cục/màu/cỡ chữ theo bản thiết kế Pen "Vật tư — Cung Cấp Bổ Sung".
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { CheckCircle2, Clock3, FileText, Plus, Send, XCircle } from 'lucide-react'
import { PageHeader } from '@/components/shared/PageHeader'
import { EmptyState } from '@/components/shared/EmptyState'
import { useSeasonContext, useSeasonLocked } from '@/features/season/season-context'
import { viDateTime } from '@/lib/format'
import { cn } from '@/lib/utils'
import { usePurchaseRequests, type PurchaseRequestDto } from '../api'
import { PurchaseFormDialog } from './PurchaseFormDialog'
import { PurchaseSubmitDialog } from './PurchaseSubmitDialog'
import { PurchaseCancelDialog } from './PurchaseCancelDialog'
import { useAuth } from '@/lib/auth'

const CARD =
  'w-full overflow-hidden rounded-[16px] border border-[#E3EAE0] bg-white shadow-[0px_1px_2px_#06281B0A]'
const RULE = 'h-px w-full bg-[#ECF1E9]'
const TH = 'whitespace-nowrap font-mono text-[9px] font-semibold uppercase tracking-[1px] text-[#8C9F94]'

const PILL: Record<string, string> = {
  PLANNING: 'border-[#EDD9A6] bg-[#FCF3DE] text-[#9A6A0C]',
  PENDING_APPROVAL: 'border-[#EDD9A6] bg-[#FCF3DE] text-[#9A6A0C]',
  APPROVED: 'border-[#CBE3D2] bg-[#E9F4EC] text-[#1B6B45]',
  REJECTED: 'border-[#EFCFC7] bg-[#FBEDEA] text-[#A33F37]',
  PURCHASED: 'border-[#DDE8D6] bg-[#EDF4EA] text-[#3F7F5B]',
  COMPLETED: 'border-[#CBE3D2] bg-[#E9F4EC] text-[#1B6B45]',
  CANCELLED: 'border-[#E4EAE0] bg-[#F3F6F1] text-[#6B8175]',
}

export default function PurchaseListPage() {
  const { t } = useTranslation()
  const { user } = useAuth()
  // 03/12/2026: danh sách phải theo mùa đang chọn trên header; trước đây thiếu `seasonId`
  // nên BE trả mọi khu vực của giáo xứ ⇒ dữ liệu mùa cũ lọt vào mùa đang xem.
  const { seasonId } = useSeasonContext()
  // 05/12/2026: mùa đã chốt/lưu trữ → BE chặn tạo/gửi yêu cầu mua (SEASON_CLOSED).
  const seasonLocked = useSeasonLocked()
  const [selectedAreaId, setSelectedAreaId] = useState<string>('')
  const [selectedStatus, setSelectedStatus] = useState<string>('')
  const [formOpen, setFormOpen] = useState(false)
  const [submitTarget, setSubmitTarget] = useState<PurchaseRequestDto | null>(null)
  const [cancelTarget, setCancelTarget] = useState<PurchaseRequestDto | null>(null)

  const { data: requests = [], isPending } = usePurchaseRequests({
    seasonId,
    workAreaId: selectedAreaId || undefined,
    status: (selectedStatus as PurchaseRequestDto['status']) || undefined,
  })

  // Đổi mùa thì bỏ lọc khu vực cũ (khu của mùa trước không còn trong danh sách).
  useEffect(() => {
    setSelectedAreaId('')
  }, [seasonId])

  const workAreas = useMemo(() => {
    const map = new Map<string, string>()
    for (const r of requests) {
      if (r.workAreaId && r.workAreaName) map.set(r.workAreaId, r.workAreaName)
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }))
  }, [requests])

  const stats = useMemo(() => {
    const total = requests.length
    const draft = requests.filter((r) => r.status === 'PLANNING').length
    const pending = requests.filter((r) => r.status === 'PENDING_APPROVAL').length
    const approved = requests.filter((r) => r.status === 'APPROVED').length
    return { total, draft, pending, approved }
  }, [requests])

  const statusLabel = (status: string) => {
    const key = `status.${status}`
    const label = t(key)
    return label === key ? status : label
  }

  const statCards = [
    { key: 'total', icon: FileText, label: t('features.purchases.stats.total'), value: stats.total, hint: t('features.purchases.statTotalHint', { defaultValue: 'Trong mùa' }), warn: false },
    { key: 'draft', icon: Clock3, label: t('features.purchases.stats.draft'), value: stats.draft, hint: t('features.purchases.statDraftHint', { defaultValue: 'Chưa gửi duyệt' }), warn: false },
    { key: 'pending', icon: Clock3, label: t('features.purchases.stats.pending'), value: stats.pending, hint: t('features.purchases.statPendingHint', { defaultValue: 'Chờ ban phụ trách' }), warn: stats.pending > 0 },
    { key: 'approved', icon: CheckCircle2, label: t('features.purchases.stats.approved'), value: stats.approved, hint: t('features.purchases.statApprovedHint', { defaultValue: 'Được cấp vật tư' }), warn: false },
  ]

  return (
    <div>
      <PageHeader
        title={t('features.purchases.title')}
        sub={t('features.purchases.sub')}
        actions={
          !seasonLocked && (
            <button
              type="button"
              onClick={() => setFormOpen(true)}
              className="flex h-[38px] items-center gap-[7px] rounded-[11px] bg-[#0A5C36] px-3 text-[12px] font-bold text-white shadow-[0px_6px_14px_#0A5C362E] transition-colors hover:bg-[#0D7344]"
            >
              <Plus className="size-[14px] text-[#F2D07A]" aria-hidden />
              {t('features.purchases.create')}
            </button>
          )
        }
      />

      <div className="flex w-full flex-col gap-[16px]">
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
              <span className="font-mono text-[28px] font-extrabold leading-[28px] tracking-[-1px] text-[#0B2E1F]">
                {value}
              </span>
              <span className="w-full text-[10.5px] leading-[15px] text-[#8AA298]">{hint}</span>
            </section>
          ))}
        </div>

        <section id="purchase-request-table-card" className={CARD}>
          <div className="flex w-full flex-wrap items-center justify-between gap-3 px-4 py-[14px]">
            <span className="text-[9.5px] font-semibold uppercase tracking-[1.1px] text-[#8C9F94]">
              {t('features.purchases.cardHead', { defaultValue: 'Yêu cầu cung cấp' })}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {workAreas.length > 1 && (
                <select
                  aria-label={t('features.purchases.area')}
                  className="h-[26px] max-w-[190px] rounded-[8px] border border-[#E7EEE3] bg-[#F7F9F5] px-2 text-[10px] text-[#6B8175]"
                  value={selectedAreaId}
                  onChange={(e) => setSelectedAreaId(e.target.value)}
                >
                  <option value="">{t('features.purchases.filterAllAreas')}</option>
                  {workAreas.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              )}
              <select
                aria-label={t('common.status')}
                className="h-[26px] rounded-[8px] border border-[#E7EEE3] bg-[#F7F9F5] px-2 text-[10px] text-[#6B8175]"
                value={selectedStatus}
                onChange={(e) => setSelectedStatus(e.target.value)}
              >
                <option value="">{t('features.purchases.filterAllStatus')}</option>
                <option value="PLANNING">{t('status.PLANNING')}</option>
                <option value="PENDING_APPROVAL">{t('status.PENDING_APPROVAL')}</option>
                <option value="APPROVED">{t('status.APPROVED')}</option>
                <option value="REJECTED">{t('status.REJECTED')}</option>
                <option value="CANCELLED">{t('status.CANCELLED')}</option>
              </select>
              <span className="flex w-fit items-center rounded-full bg-[#F1F6EE] px-[9px] py-1 text-[10px] font-bold text-[#4F7A61]">
                {t('features.purchases.requestsCount', { defaultValue: '{{count}} yêu cầu', count: requests.length })}
              </span>
            </div>
          </div>
          <div className={RULE} />
          <div className="flex w-full items-center gap-3 bg-[#F7F9F5] px-4 py-[10px]">
            <span className={cn(TH, 'w-[96px] shrink-0')}>{t('features.purchases.code')}</span>
            <span className={cn(TH, 'min-w-0 flex-1')}>{t('features.purchases.area')}</span>
            <span className={cn(TH, 'min-w-0 flex-1')}>{t('features.purchases.materials')}</span>
            <span className={cn(TH, 'w-[110px] shrink-0')}>{t('features.purchases.createdAt')}</span>
            <span className={cn(TH, 'w-[130px] shrink-0')}>{t('common.status')}</span>
            <span className={cn(TH, 'w-[110px] shrink-0 text-right')}>{t('common.actions')}</span>
          </div>

          {isPending ? (
            <p className="py-10 text-center font-mono text-xs text-[#8AA298]">{t('common.loading')}</p>
          ) : requests.length === 0 ? (
            <div className="py-8">
              <EmptyState text={t('features.purchases.empty')} />
            </div>
          ) : (
            <ul className="flex w-full flex-col">
              {requests.map((r: PurchaseRequestDto) => (
                <li
                  key={r.id}
                  className="flex w-full items-center gap-3 border-b border-[#F0F4EC] px-4 py-[11px] transition-colors last:border-0 hover:bg-[#FAFCF8]"
                >
                  <span className="w-[96px] shrink-0">
                    <Link
                      to={`/material-officer/purchases/${r.id}`}
                      className="rounded-[5px] bg-[#F3F6F1] px-[6px] py-[2px] font-mono text-[9px] font-bold text-[#52705F] hover:text-[#0A5C36]"
                      title={t('features.purchases.viewDetail')}
                    >
                      #{r.id.slice(0, 8)}
                    </Link>
                  </span>
                  <span className="min-w-0 flex-1 truncate text-[11.5px] font-semibold text-[#0B2E1F]">
                    {r.workAreaName || '—'}
                  </span>
                  <span className="min-w-0 flex-1">
                    {r.items && r.items.length > 0 ? (
                      <span className="flex flex-col">
                        <span className="truncate text-[11px] text-[#233A2E]">
                          {r.items[0].materialName} × {r.items[0].requestedQuantity} {r.items[0].unit}
                        </span>
                        {r.items.length > 1 && (
                          <span className="font-mono text-[9px] text-[#A3B4A9]">
                            {t('features.purchases.moreItems', {
                              defaultValue: '+{{count}} vật tư khác',
                              count: r.items.length - 1,
                            })}
                          </span>
                        )}
                      </span>
                    ) : (
                      <span className="text-[11px] text-[#A3B4A9]">—</span>
                    )}
                  </span>
                  <span className="w-[110px] shrink-0 font-mono text-[9.5px] text-[#7C9287]">
                    {viDateTime(r.createdAt)}
                  </span>
                  <span className="w-[130px] shrink-0">
                    <span
                      className={cn(
                        'inline-flex items-center rounded-full border px-[9px] py-1 text-[10px] font-semibold',
                        PILL[r.status] ?? 'border-[#E4EAE0] bg-[#F3F6F1] text-[#6B8175]',
                      )}
                    >
                      {statusLabel(r.status)}
                    </span>
                  </span>
                  <span className="flex w-[110px] shrink-0 items-center justify-end gap-[5px]">
                    <Link
                      to={`/material-officer/purchases/${r.id}`}
                      className="whitespace-nowrap text-[10.5px] font-bold text-[#0A5C36] hover:underline"
                    >
                      {t('features.purchases.viewDetailAction')}
                    </Link>
                    {user?.role === 'MO' && !seasonLocked && ['PLANNING', 'PENDING_APPROVAL'].includes(r.status) && (
                      <button type="button" aria-label={t('features.purchases.cancelRequest')}
                        title={t('features.purchases.cancelRequest')} onClick={() => setCancelTarget(r)}
                        className="grid size-6 shrink-0 place-items-center rounded-[7px] bg-destructive/10 text-destructive hover:bg-destructive/20">
                        <XCircle className="size-3" aria-hidden />
                      </button>
                    )}
                    {r.status === 'PLANNING' && !seasonLocked && (
                      <button
                        type="button"
                        aria-label={t('features.purchases.send')}
                        title={t('features.purchases.send')}
                        onClick={() => setSubmitTarget(r)}
                        className="grid size-6 place-items-center rounded-[7px] bg-[#0A5C36] text-white transition-colors hover:bg-[#0D7344] disabled:opacity-50"
                      >
                        <Send className="size-[11px]" aria-hidden />
                      </button>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          )}

          <div className="flex w-full items-center justify-between border-t border-[#ECF1E9] px-4 py-[11px]">
            <span className="text-[10.5px] text-[#96AAA0]">
              {t('features.purchases.listFoot', {
                defaultValue: '{{count}} yêu cầu trong mùa',
                count: requests.length,
              })}
            </span>
          </div>
        </section>
      </div>

      {formOpen && <PurchaseFormDialog onClose={() => setFormOpen(false)} />}

      {cancelTarget && <PurchaseCancelDialog request={cancelTarget} onClose={() => setCancelTarget(null)} />}

      {submitTarget && (
        <PurchaseSubmitDialog request={submitTarget} onClose={() => setSubmitTarget(null)} />
      )}
    </div>
  )
}

// F5: useSendForApproval integration verified
