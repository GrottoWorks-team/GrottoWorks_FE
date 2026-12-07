// 07/12/2026 — cơ chế nhắc role biết ĐÃ ĐẾN LÚC thu dọn / kết mùa.
// Hiện khi mùa đang chọn ở giai đoạn READY (mọi việc xong, chuẩn bị chốt) hoặc COMPLETED (còn quyết toán/ký).
// Mỗi role thấy đúng việc của mình + link tới màn hình tương ứng.
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ArrowRight, CalendarCheck, Info } from 'lucide-react'
import { useAuth } from '@/lib/auth'
import { useSeasons } from '@/features/season/api'
import { useSeasonContext } from '@/features/season/season-context'
import type { Role } from '@/types'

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

export function SeasonCloseoutBanner() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const { seasonId } = useSeasonContext()
  const { data: seasons = [] } = useSeasons()

  const role = user?.role
  const steps = role ? ROLE_STEPS[role] : undefined
  if (!steps?.length) return null

  const selected = seasons.find((season) => season.id === seasonId)
  const latest = [...seasons].sort((a, b) => b.year - a.year)[0]
  const season = selected ?? latest
  const status = String(season?.status ?? '').toUpperCase()
  if (!season || (status !== 'READY' && status !== 'COMPLETED')) return null

  const ready = status === 'READY'
  return (
    <div className="mb-4 w-full rounded-[14px] border border-[#E7DDBE] bg-[#FBF7E9] px-4 py-3">
      <div className="flex flex-wrap items-center gap-2">
        {ready ? (
          <CalendarCheck className="size-4 text-[#8A6412]" aria-hidden />
        ) : (
          <Info className="size-4 text-[#8A6412]" aria-hidden />
        )}
        <p className="text-[12px] font-bold text-[#6B4E0C]">
          {ready ? t('features.season.closeoutBannerReady') : t('features.season.closeoutBannerCompleted')}
        </p>
        <span className="rounded-full bg-white px-2 py-0.5 font-mono text-[10px] font-semibold text-[#8A6412]">
          {season.name ?? season.year}
        </span>
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
        {steps.map((step, index) => (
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
