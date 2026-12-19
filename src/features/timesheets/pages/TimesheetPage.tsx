// Chấm công (/leader/timesheets) — BE TaskExecution attendance.
// Leader duyệt đơn xin check-in, đơn sửa giờ và xem tổng giờ công theo khu.
// Check-in/out & gửi đơn sửa thuộc app mobile nên web không tạo bản ghi.
// Bố cục/màu/cỡ chữ theo bản thiết kế Pen "Khu — Giờ Đóng Góp".
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useQueries } from '@tanstack/react-query'
import { Check, ClipboardList, Clock3, FileClock, X } from 'lucide-react'
import { PageHeader } from '@/components/shared/PageHeader'
import { EmptyState } from '@/components/shared/EmptyState'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useToast } from '@/components/ui/toast'
import { useScopedAreas } from '@/features/areas/api'
import { useUsers } from '@/features/users/api'
import { useAuth } from '@/lib/auth'
import { viDateTime } from '@/lib/format'
import { cn } from '@/lib/utils'
import {
  attendanceRequestQuery,
  useAttendanceCorrections,
  useAttendanceRequests,
  useCloseAttendanceSession,
  useOpenAttendanceSessions,
  useReviewAttendanceRequest,
  useReviewCorrection,
  useWorkingHours,
} from '../api'
import type { OpenAttendanceSession } from '../api'
import type {
  AttendanceCorrection,
  AttendanceCorrectionStatus,
  AttendanceRequest,
  AttendanceRequestStatus,
  WorkingHourSummary,
} from '@/types'

// BE main CHƯA có `POST /attendance/{id}/close` (chỉ nằm ở nhánh
// `phongnltse/task-team-leader-progress`). Gọi vào là 404 nên nút bị khoá;
// khi BE merge thì đổi thành true — không phải sửa chỗ nào khác.
const CLOSE_SESSION_SUPPORTED = false

const CARD =
  'w-full overflow-hidden rounded-[16px] border border-[#E3EAE0] bg-white shadow-[0px_1px_2px_#06281B0A]'
const RULE = 'h-px w-full bg-[#ECF1E9]'
const TH = 'font-mono text-[9px] font-semibold uppercase tracking-[1px] text-[#8C9F94]'

const STATUS_CHIP: Record<string, string> = {
  PENDING: 'bg-[#FCF3DE] border-[#EDD9A6] text-[#9A6A0C]',
  APPROVED: 'bg-[#E9F4EC] border-[#CBE3D2] text-[#1B6B45]',
  REJECTED: 'bg-[#FBEDEA] border-[#EFCFC7] text-[#A33F37]',
  CANCELLED: 'bg-[#F7F9F5] border-[#E7EEE3] text-[#8AA298]',
}

function ReviewDialog({
  title,
  label,
  required,
  onClose,
  onSubmit,
}: {
  title: string
  label?: string
  required?: boolean
  onClose: () => void
  onSubmit: (note: string) => Promise<void>
}) {
  const { t } = useTranslation()
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async () => {
    setBusy(true)
    try {
      await onSubmit(note)
      onClose()
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog
      closeOnBackdrop={false}
      open
      onClose={onClose}
      title={title}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button onClick={submit} disabled={busy || (required && !note.trim())}>
            {t('common.confirm')}
          </Button>
        </>
      }
    >
      <Label htmlFor="review-note">{label ?? t('features.timesheets.reviewNote')}</Label>
      <Input id="review-note" value={note} onChange={(e) => setNote(e.target.value)} />
    </Dialog>
  )
}

export default function TimesheetPage() {
  const { t } = useTranslation()
  const toast = useToast()
  const { user } = useAuth()
  const { data: areas = [] } = useScopedAreas()
  const { data: users = [] } = useUsers()

  const myAreas = useMemo(
    () => (user?.role === 'LEADER' ? areas.filter((a) => a.leaderId === user.id) : areas),
    [areas, user],
  )
  const [areaId, setAreaId] = useState('')
  const selected = myAreas.find((a) => a.id === areaId) ?? myAreas[0]

  // Tab trạng thái: BE đã hỗ trợ `?status=` nên chỉ cần đổi tham số truy vấn.
  const [requestStatus, setRequestStatus] = useState<AttendanceRequestStatus>('PENDING')
  const [correctionStatus, setCorrectionStatus] = useState<AttendanceCorrectionStatus>('PENDING')
  const { data: pendingRequests = [] } = useAttendanceRequests(selected?.id, 'PENDING')
  const { data: pendingCorrections = [] } = useAttendanceCorrections(selected?.id, 'PENDING')
  const { data: requests = [], isPending: requestsPending } = useAttendanceRequests(selected?.id, requestStatus)
  const { data: corrections = [], isPending: correctionsPending } = useAttendanceCorrections(
    selected?.id,
    correctionStatus,
  )
  const { data: hours = [] } = useWorkingHours(selected?.id)
  const reviewRequest = useReviewAttendanceRequest()
  const reviewCorrection = useReviewCorrection()
  const closeSession = useCloseAttendanceSession()

  // Đơn chờ ở các khu KHÁC: bảng đơn chỉ theo khu đang chọn nên cần nhắc để leader không bỏ sót.
  const areaPending = useQueries({
    queries: myAreas.map((area) => attendanceRequestQuery(area.id, 'PENDING')),
  })
  const otherAreasPending = areaPending.reduce(
    (sum, query, index) => (myAreas[index]?.id === selected?.id ? sum : sum + (query.data?.length ?? 0)),
    0,
  )

  const [closing, setClosing] = useState<OpenAttendanceSession | null>(null)
  const [tab, setTab] = useState<'request' | 'correction'>('request')

  const [rejecting, setRejecting] = useState<
    { kind: 'request'; item: AttendanceRequest } | { kind: 'correction'; item: AttendanceCorrection } | null
  >(null)

  const userName = (id?: string | null) => {
    if (!id) return t('features.timesheets.unknownVolunteer')
    return users.find((u) => u.id === id)?.name ?? id.slice(0, 8)
  }

  // `CHECK_IN`/`CHECK_OUT` từ BE → nhãn tiếng Việt; thiếu bản dịch thì giữ nguyên.
  const requestTypeLabel = (type: string) => {
    const key = `features.timesheets.type.${type}`
    const label = t(key)
    return label === key ? type : label
  }

  const statusLabel = (status: string) => {
    const key = `status.${status}`
    const label = t(key)
    return label === key ? status : label
  }

  const approveRequest = async (request: AttendanceRequest) => {
    try {
      await reviewRequest.mutateAsync({ requestId: request.id, approve: true, version: request.version })
      toast(t('features.timesheets.approvedReq'))
    } catch {
      toast(t('common.error'), 'alert')
    }
  }

  const approveCorrection = async (correction: AttendanceCorrection) => {
    try {
      await reviewCorrection.mutateAsync({
        correctionId: correction.id,
        approve: true,
        version: correction.version,
      })
      toast(t('features.timesheets.approvedCorr'))
    } catch {
      toast(t('common.error'), 'alert')
    }
  }

  const totalHours = hours.reduce((sum, h) => sum + Number(h.approvedHours), 0)
  // Cảnh báo phiên mở quá lâu: lọc theo khu đang chọn để khớp với bảng đơn bên trên.
  const { data: openSessions = [] } = useOpenAttendanceSessions(undefined, selected?.id)

  if (!myAreas.length) return <EmptyState text={t('features.tasks.noArea')} />

  const statusOptions: { value: string; label: string }[] = [
    { value: 'PENDING', label: t('features.timesheets.statusPending') },
    { value: 'APPROVED', label: t('features.timesheets.statusApproved') },
    { value: 'REJECTED', label: t('features.timesheets.statusRejected') },
    { value: 'CANCELLED', label: t('features.timesheets.statusCancelled') },
  ]
  const activeStatus = tab === 'request' ? requestStatus : correctionStatus
  const setActiveStatus = (value: string) => {
    if (tab === 'request') setRequestStatus(value as AttendanceRequestStatus)
    else setCorrectionStatus(value as AttendanceCorrectionStatus)
  }
  const rowsCount = tab === 'request' ? requests.length : corrections.length
  const busy = tab === 'request' ? requestsPending : correctionsPending

  const stats = [
    {
      key: 'requests',
      icon: ClipboardList,
      warn: pendingRequests.length > 0,
      label: t('features.timesheets.pendingRequests'),
      value: t('features.timesheets.requestUnitValue', { defaultValue: '{{count}} đơn', count: pendingRequests.length }),
      hint: t('features.timesheets.pendingRequestsHint', { defaultValue: 'Chờ trưởng khu duyệt' }),
    },
    {
      key: 'corrections',
      icon: FileClock,
      warn: pendingCorrections.length > 0,
      label: t('features.timesheets.pendingCorrections'),
      value: t('features.timesheets.requestUnitValue', { defaultValue: '{{count}} đơn', count: pendingCorrections.length }),
      hint: t('features.timesheets.pendingCorrectionsHint', { defaultValue: 'Yêu cầu điều chỉnh giờ' }),
    },
    {
      key: 'hours',
      icon: Clock3,
      warn: false,
      label: t('features.timesheets.totalApprovedHours'),
      value: t('features.timesheets.hourUnitValue', { defaultValue: '{{count}} giờ', count: totalHours }),
      hint: t('features.timesheets.totalHoursHint', { defaultValue: 'Trong khu vực này' }),
    },
  ]

  return (
    <div>
      <PageHeader
        title={t('features.timesheets.title')}
        sub={t('features.timesheets.sub')}
        actions={
          <select
            aria-label={t('features.allocations.area')}
            value={selected?.id ?? ''}
            onChange={(e) => setAreaId(e.target.value)}
            className="h-[38px] max-w-56 rounded-[11px] border border-[#DBE5D6] bg-white px-3 text-[12px] font-semibold text-[#2C463A] focus-visible:outline-none focus-visible:border-[#0A5C36]"
          >
            {myAreas.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        }
      />

      <div className="flex w-full flex-col gap-[16px]">
        <div className="grid w-full gap-[14px] sm:grid-cols-3">
          {stats.map(({ key, icon: Icon, label, value, hint, warn }) => (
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
              <span className="font-mono text-[26px] font-extrabold leading-[26px] tracking-[-0.8px] text-[#0B2E1F]">
                {value}
              </span>
              <span className="w-full text-[10.5px] leading-[15px] text-[#8AA298]">{hint}</span>
            </section>
          ))}
        </div>

        {otherAreasPending > 0 && (
          <p className="w-full rounded-[12px] border border-[#E9EFE6] bg-[#F7F9F5] p-[9px_12px] text-[10.5px] text-[#7C9287]">
            {t('features.timesheets.otherAreasPending', { count: otherAreasPending })}
          </p>
        )}

        <section id="e2e-card" className={CARD}>
          <div className="flex w-full flex-wrap items-center justify-between gap-3 px-4 py-[12px]">
            <div className="flex w-fit items-center gap-1 rounded-[10px] bg-[#EAF0E6] p-[3px]">
              {(
                [
                  { key: 'request', label: t('features.timesheets.requestsHeading') },
                  { key: 'correction', label: t('features.timesheets.correctionsHeading') },
                ] as const
              ).map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setTab(item.key)}
                  aria-pressed={tab === item.key}
                  className={cn(
                    'flex h-[28px] items-center rounded-[8px] px-[11px] text-[11px] transition-colors',
                    tab === item.key
                      ? 'bg-white font-bold text-[#0A5C36] shadow-[0px_1px_3px_#06281B1A]'
                      : 'font-medium text-[#7C9287] hover:text-[#0B2E1F]',
                  )}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <div className="flex w-fit flex-wrap items-center gap-[6px]">
              {statusOptions
                .filter((option) => option.value !== 'CANCELLED' || tab === 'request')
                .map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setActiveStatus(option.value)}
                    aria-pressed={activeStatus === option.value}
                    className={cn(
                      'rounded-full border px-[9px] py-1 text-[10px] font-semibold transition-colors',
                      activeStatus === option.value
                        ? STATUS_CHIP[option.value]
                        : 'border-[#E7EEE3] bg-[#F7F9F5] font-medium text-[#8AA298] hover:text-[#0B2E1F]',
                    )}
                  >
                    {option.label}
                  </button>
                ))}
            </div>
          </div>
          <div className={RULE} />
          <div className="flex w-full items-center gap-3 bg-[#F7F9F5] px-4 py-[10px]">
            <span className={cn(TH, 'min-w-0 flex-1')}>{t('features.timesheets.volunteer')}</span>
            <span className={cn(TH, 'min-w-0 flex-1')}>{t('features.timesheets.task')}</span>
            <span className={cn(TH, 'w-[120px] shrink-0')}>
              {tab === 'request' ? t('features.timesheets.requestType') : t('features.timesheets.original')}
            </span>
            <span className={cn(TH, 'w-[130px] shrink-0')}>{t('features.timesheets.requestedAt')}</span>
            <span className={cn(TH, 'w-[110px] shrink-0')}>{t('common.status')}</span>
            <span className={cn(TH, 'w-[80px] shrink-0 text-right')}>{t('common.actions')}</span>
          </div>

          {busy ? (
            <p className="py-10 text-center font-mono text-xs text-[#8AA298]">{t('common.loading')}</p>
          ) : rowsCount === 0 ? (
            <div className="flex flex-col items-center gap-[9px] px-4 py-12 text-center">
              <Clock3 className="size-6 text-[#C2D0C4]" aria-hidden />
              <span className="text-[12px] font-semibold text-[#7C9287]">{t('features.timesheets.emptyByStatus')}</span>
              <span className="w-[380px] max-w-full text-[10px] leading-[15px] text-[#A3B4A9]">
                {t('features.timesheets.emptyHint', {
                  defaultValue: 'Đơn điểm danh và yêu cầu sửa giờ của tình nguyện viên trong khu sẽ hiện tại đây.',
                })}
              </span>
            </div>
          ) : tab === 'request' ? (
            <ul className="flex w-full flex-col">
              {requests.map((row) => (
                <li
                  key={row.id}
                  className="flex w-full items-center gap-3 border-b border-[#F0F4EC] px-4 py-[11px] last:border-0"
                >
                  <div className="flex min-w-0 flex-1 flex-col gap-[2px]">
                    <span className="w-full truncate text-[12px] font-bold text-[#0B2E1F]">{userName(row.volunteerId)}</span>
                    {row.note && <span className="w-full truncate text-[10px] text-[#9AAE9F]">{row.note}</span>}
                  </div>
                  <span className="min-w-0 flex-1 truncate text-[11px] text-[#5C7468]">{row.taskName ?? '—'}</span>
                  <span className="w-[120px] shrink-0 text-[11px] text-[#5C7468]">{requestTypeLabel(row.type)}</span>
                  <span className="w-[130px] shrink-0 font-mono text-[10px] text-[#5C7468]">
                    {viDateTime(row.requestedAt)}
                  </span>
                  <span className="w-[110px] shrink-0">
                    <span
                      className={cn(
                        'inline-flex items-center rounded-full border px-[9px] py-1 text-[10px] font-semibold',
                        STATUS_CHIP[row.status] ?? STATUS_CHIP.CANCELLED,
                      )}
                    >
                      {statusLabel(row.status)}
                    </span>
                  </span>
                  <span className="flex w-[80px] shrink-0 items-center justify-end gap-[6px]">
                    {row.status === 'PENDING' ? (
                      <>
                        <button
                          type="button"
                          onClick={() => approveRequest(row)}
                          aria-label={t('features.timesheets.approve')}
                          title={t('features.timesheets.approve')}
                          className="grid size-6 place-items-center rounded-[7px] bg-[#0A5C36] text-white transition-colors hover:bg-[#0D7344]"
                        >
                          <Check className="size-[12px]" aria-hidden />
                        </button>
                        <button
                          type="button"
                          onClick={() => setRejecting({ kind: 'request', item: row })}
                          aria-label={t('features.timesheets.reject')}
                          title={t('features.timesheets.reject')}
                          className="grid size-6 place-items-center rounded-[7px] border border-[#EFCFC7] bg-[#FBEDEA] text-[#A33F37] transition-colors hover:bg-[#F7DDD8]"
                        >
                          <X className="size-[12px]" aria-hidden />
                        </button>
                      </>
                    ) : (
                      <span className="text-[10.5px] text-[#A3B4A9]">—</span>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <ul className="flex w-full flex-col">
              {corrections.map((row) => (
                <li
                  key={row.id}
                  className="flex w-full items-center gap-3 border-b border-[#F0F4EC] px-4 py-[11px] last:border-0"
                >
                  <div className="flex min-w-0 flex-1 flex-col gap-[2px]">
                    <span className="w-full truncate text-[12px] font-bold text-[#0B2E1F]">{userName(row.requestedBy)}</span>
                    <span className="w-full truncate text-[10px] text-[#9AAE9F]">{row.reason}</span>
                  </div>
                  <span className="min-w-0 flex-1 truncate font-mono text-[10px] text-[#5C7468]">
                    {viDateTime(row.originalCheckInAt)} → {row.originalCheckOutAt ? viDateTime(row.originalCheckOutAt) : '—'}
                  </span>
                  <span className="w-[120px] shrink-0 font-mono text-[10px] text-[#5C7468]">
                    {viDateTime(row.requestedCheckInAt)} → {viDateTime(row.requestedCheckOutAt)}
                  </span>
                  <span className="w-[130px] shrink-0 text-[11px] text-[#5C7468]">—</span>
                  <span className="w-[110px] shrink-0">
                    <span
                      className={cn(
                        'inline-flex items-center rounded-full border px-[9px] py-1 text-[10px] font-semibold',
                        STATUS_CHIP[row.status] ?? STATUS_CHIP.CANCELLED,
                      )}
                    >
                      {statusLabel(row.status)}
                    </span>
                  </span>
                  <span className="flex w-[80px] shrink-0 items-center justify-end gap-[6px]">
                    {row.status === 'PENDING' ? (
                      <>
                        <button
                          type="button"
                          onClick={() => approveCorrection(row)}
                          aria-label={t('features.timesheets.approve')}
                          title={t('features.timesheets.approve')}
                          className="grid size-6 place-items-center rounded-[7px] bg-[#0A5C36] text-white transition-colors hover:bg-[#0D7344]"
                        >
                          <Check className="size-[12px]" aria-hidden />
                        </button>
                        <button
                          type="button"
                          onClick={() => setRejecting({ kind: 'correction', item: row })}
                          aria-label={t('features.timesheets.reject')}
                          title={t('features.timesheets.reject')}
                          className="grid size-6 place-items-center rounded-[7px] border border-[#EFCFC7] bg-[#FBEDEA] text-[#A33F37] transition-colors hover:bg-[#F7DDD8]"
                        >
                          <X className="size-[12px]" aria-hidden />
                        </button>
                      </>
                    ) : (
                      <span className="text-[10.5px] text-[#A3B4A9]">—</span>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          )}

          <div className="flex w-full items-center justify-between border-t border-[#ECF1E9] px-4 py-[11px]">
            <span className="text-[10.5px] text-[#96AAA0]">
              {t('features.timesheets.rowsFoot', { count: rowsCount })}
            </span>
          </div>
        </section>

        <section className={CARD}>
          <div className="flex w-full items-center justify-between px-4 py-[14px]">
            <span className="text-[9.5px] font-semibold uppercase tracking-[1.1px] text-[#8C9F94]">
              {t('features.timesheets.hoursTitle')}
            </span>
            <span className="font-mono text-[10px] font-bold text-[#0B2E1F]">
              {t('features.timesheets.hourUnitValue', { defaultValue: '{{count}} giờ', count: totalHours })}
            </span>
          </div>
          <div className={RULE} />
          <div className="flex w-full items-center gap-3 bg-[#F7F9F5] px-4 py-[10px]">
            <span className={cn(TH, 'min-w-0 flex-1')}>{t('features.timesheets.volunteer')}</span>
            <span className={cn(TH, 'w-[120px] shrink-0 text-right')}>{t('features.timesheets.hours')}</span>
          </div>
          {hours.length === 0 ? (
            <p className="py-8 text-center text-[11px] text-[#A3B4A9]">{t('features.timesheets.noHours')}</p>
          ) : (
            <ul className="flex w-full flex-col">
              {hours.map((row: WorkingHourSummary) => (
                <li
                  key={row.volunteerId}
                  className="flex w-full items-center gap-3 border-b border-[#F0F4EC] px-4 py-[10px] last:border-0"
                >
                  <span className="min-w-0 flex-1 truncate text-[11.5px] font-semibold text-[#233A2E]">
                    {userName(row.volunteerId)}
                  </span>
                  <span className="w-[120px] shrink-0 text-right font-mono text-[11px] font-bold text-[#0B2E1F]">
                    {row.approvedHours}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {openSessions.length > 0 && (
          <div className="w-full rounded-[12px] border border-[#EFCFC7] bg-[#FBEDEA] p-[10px_12px]">
            <p className="mb-2 text-[10.5px] font-bold text-[#A33F37]">{t('features.timesheets.openSessionsTitle')}</p>
            <ul className="flex flex-col gap-2">
              {openSessions.map((row) => {
                const hoursOpen = (Date.now() - new Date(row.checkInAt).getTime()) / 3_600_000
                return (
                  <li key={row.id} className="flex flex-wrap items-center justify-between gap-2">
                    <span className="min-w-0 text-[11px] text-[#233A2E]">
                      <span className="font-semibold">{userName(row.volunteerId)}</span>
                      {' · '}
                      {row.taskName ?? '—'}
                      {' · '}
                      {t('features.timesheets.checkedInAt', { at: viDateTime(row.checkInAt) })}
                    </span>
                    <span className="flex items-center gap-2">
                      <span className="font-mono text-[10.5px] font-bold text-[#A33F37]">
                        {t('features.timesheets.hoursOpen', { hours: hoursOpen.toFixed(1) })}
                      </span>
                      <button
                        type="button"
                        onClick={() => setClosing(row)}
                        disabled={!CLOSE_SESSION_SUPPORTED}
                        title={CLOSE_SESSION_SUPPORTED ? undefined : t('features.timesheets.closeSessionUnavailable')}
                        className="flex h-[26px] items-center gap-[5px] rounded-[8px] border border-[#EFCFC7] bg-white px-2 text-[10px] font-semibold text-[#A33F37] disabled:opacity-55"
                      >
                        <Check className="size-3" aria-hidden />
                        {t('features.timesheets.closeSession')}
                      </button>
                    </span>
                  </li>
                )
              })}
            </ul>
          </div>
        )}
      </div>

      {closing && (
        <ReviewDialog
          title={t('features.timesheets.closeSessionTitle')}
          label={t('features.timesheets.closeSessionReason')}
          required
          onClose={() => setClosing(null)}
          onSubmit={async (reason) => {
            try {
              await closeSession.mutateAsync({ attendanceId: closing.id, version: closing.version, reason })
              toast(t('features.timesheets.sessionClosed'))
            } catch {
              toast(t('common.error'), 'alert')
            }
          }}
        />
      )}

      {rejecting && (
        <ReviewDialog
          title={
            rejecting.kind === 'request'
              ? t('features.timesheets.rejectReqTitle')
              : t('features.timesheets.rejectCorrTitle')
          }
          label={t('features.timesheets.rejectReason')}
          required
          onClose={() => setRejecting(null)}
          onSubmit={async (note) => {
            try {
              if (rejecting.kind === 'request') {
                await reviewRequest.mutateAsync({
                  requestId: rejecting.item.id,
                  approve: false,
                  version: rejecting.item.version,
                  reviewNote: note,
                })
                toast(t('features.timesheets.rejectedReq'))
              } else {
                await reviewCorrection.mutateAsync({
                  correctionId: rejecting.item.id,
                  approve: false,
                  version: rejecting.item.version,
                  reviewNote: note,
                })
                toast(t('features.timesheets.rejectedCorr'))
              }
            } catch {
              toast(t('common.error'), 'alert')
            }
          }}
        />
      )}
    </div>
  )
}
