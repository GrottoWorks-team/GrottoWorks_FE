// 07/12/2026 — cơ chế nhắc role biết ĐÃ ĐẾN LÚC thu dọn / kết mùa.
//   • Mùa READY  → checklist việc của từng role trước khi chốt mùa, nhưng **chỉ hiện khi gần hạn của giáo xứ**
//     (còn ≤ 14 ngày tới `endDate`, hoặc đã quá hạn) — tránh cảnh báo treo cả mùa khi chưa cần dọn.
//   • Mùa COMPLETED nhưng CHƯA ký tất toán (`settledAt` trống) → chỉ nhắc "ký tất toán & lưu trữ".
//   • Mùa đã ký tất toán hoặc đã ARCHIVED → không hiện gì (tránh cảnh báo sai).
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ArrowRight, CalendarCheck, Info } from 'lucide-react'
import { useAuth } from '@/lib/auth'
import { useSeasons } from '@/features/season/api'
import { useSeasonContext } from '@/features/season/season-context'
import type { Role } from '@/types'

/** Số ngày trước `endDate` thì bắt đầu nhắc dọn & kết mùa. */
export const CLOSEOUT_WINDOW_DAYS = 14

/** Còn bao nhiêu ngày tới hạn (âm = đã quá hạn). `null` khi mùa không có `endDate` hợp lệ. */
export function daysUntilDeadline(endDate: string | null | undefined, now: Date = new Date()): number | null {
  if (!endDate) return null
  const end = new Date(`${endDate.slice(0, 10)}T00:00:00`)
  if (Number.isNaN(end.getTime())) return null
  const today = new Date(now)
  today.setHours(0, 0, 0, 0)
  return Math.round((end.getTime() - today.getTime()) / 86_400_000)
}

interface Step {
  labelKey: string
  to: string
}

const ROLE_STEPS: Partial<Record<Role, Step[]>> = {
  COMMUNITY: [
    { labelKey: 'features.season.closeoutCommunityStocktake', to: '/community/stocktake' },
    { labelKey: 'features.season.closeoutCommunityPublish', to: '/community/finance' },
    { labelKey: 'features.season.closeoutCommunityClose', to: '/community/seasons' },
  ],
  LEADER: [
    { labelKey: 'features.season.closeoutLeaderDismantle', to: '/leader/tasks' },
    { labelKey: 'features.season.closeoutLeaderFinishTasks', to: '/leader/tasks' },
    { labelKey: 'features.season.closeoutLeaderFinance', to: '/leader/finance' },
  ],
  MATERIAL_OFFICER: [
    { labelKey: 'features.season.closeoutMoReturn', to: '/material-officer/returns' },
    { labelKey: 'features.season.closeoutMoStocktake', to: '/community/stocktake' },
    { labelKey: 'features.season.closeoutMoBorrowed', to: '/material-officer/borrowed' },
  ],
}

/** Sau khi mùa đã chốt, việc còn lại là ký tất toán/lưu trữ — chỉ Ban hành giáo bấm được. */
const SETTLE_STEPS: Partial<Record<Role, Step[]>> = {
  COMMUNITY: [{ labelKey: 'features.season.closeoutSettleStep', to: '/community/seasons' }],
}

export function SeasonCloseoutBanner() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const { seasonId } = useSeasonContext()
  const { data: seasons = [] } = useSeasons()

  const role = user?.role

  const selected = seasons.find((season) => season.id === seasonId)
  const latest = [...seasons].sort((a, b) => b.year - a.year)[0]
  const season = selected ?? latest
  const status = String(season?.status ?? '').toUpperCase()
  if (!season) return null

  // Mùa đã lưu trữ hoặc đã chốt VÀ đã ký tất toán ⇒ không còn việc gì để nhắc.
  if (status === 'ARCHIVED') return null
  if (status === 'COMPLETED' && season.settledAt) return null

  const ready = status === 'READY'
  const completed = status === 'COMPLETED'
  if (!ready && !completed) return null

  // Chỉ nhắc dọn & kết mùa khi đã gần hạn của giáo xứ (hoặc đã quá hạn). Mùa không khai báo `endDate`
  // thì giữ nhắc như cũ để không bỏ sót việc chốt mùa.
  if (ready) {
    const daysLeft = daysUntilDeadline(season.endDate)
    if (daysLeft !== null && daysLeft > CLOSEOUT_WINDOW_DAYS) return null
  }

  const steps = role ? (ready ? ROLE_STEPS[role] : SETTLE_STEPS[role]) : undefined
  // Giai đoạn READY mà role không có việc cụ thể ⇒ không chiếm chỗ.
  if (ready && !steps?.length) return null

  return (
    <div className="mb-4 w-full rounded-[14px] border border-[#E7DDBE] bg-[#FBF7E9] px-4 py-3">
      <div className="flex flex-wrap items-center gap-2">
        {ready ? (
          <CalendarCheck className="size-4 text-[#8A6412]" aria-hidden />
        ) : (
          <Info className="size-4 text-[#8A6412]" aria-hidden />
        )}
        <p className="text-[12px] font-bold text-[#6B4E0C]">
          {ready ? t('features.season.closeoutBannerReady') : t('features.season.closeoutBannerSettle')}
        </p>
        <span className="rounded-full bg-white px-2 py-0.5 font-mono text-[10px] font-semibold text-[#8A6412]">
          {season.name ?? season.year}
        </span>
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
        {(steps ?? []).map((step, index) => (
          <li key={`${step.to}-${index}`} className="flex items-center gap-1 text-[11.5px] text-[#6B4E0C]">
            <span className="size-1.5 rounded-full bg-[#C7A64A]" aria-hidden />
            <Link className="underline decoration-[#C7A64A] underline-offset-2 hover:text-[#4E3909]" to={step.to}>
              {t(step.labelKey)}
            </Link>
            <ArrowRight className="size-3 text-[#C7A64A]" aria-hidden />
          </li>
        ))}
      </ul>
    </div>
  )
}
