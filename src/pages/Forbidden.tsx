import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router-dom'
import { ArrowLeft, Church, Home, Lock } from 'lucide-react'
import { useAuth } from '@/lib/auth'
import { errorLinks } from '@/lib/errorLinks'
import { roleHomePath } from '@/lib/roles'
import { useSeasons } from '@/features/season/api'

// Nền sao mờ quanh mép — đúng toạ độ bản thiết kế Pen "Không Đủ Quyền — 403".
const PARTICLES = [
  { size: 4, left: 180, top: 220, opacity: 0.5 },
  { size: 3, left: 240, top: 600, opacity: 0.35 },
  { size: 5, left: 1250, top: 200, opacity: 0.45 },
  { size: 3, left: 1180, top: 560, opacity: 0.3 },
  { size: 2, left: 420, top: 150, opacity: 0.4 },
  { size: 4, left: 980, top: 700, opacity: 0.35 },
  { size: 2, left: 700, top: 120, opacity: 0.3 },
  { size: 3, left: 320, top: 760, opacity: 0.3 },
  { size: 2, left: 1080, top: 320, opacity: 0.5 },
  { size: 2, left: 520, top: 660, opacity: 0.25 },
] as const

/** Vạch sàn mờ dần: mỗi vạch nhạt hơn vạch dưới 1 bậc, 14 vạch như Pen. */
const FLOOR = Array.from({ length: 14 }, (_, i) => `rgba(143, 224, 180, ${(0.035 + i * 0.011).toFixed(3)})`)

/** Vai trò máy chủ phát hành → nhãn cần có để vào khu vực đã chặn. */
const NEED_ROLE: Record<string, string> = {
  '/community-coordinator': 'COMMUNITY',
  '/parish': 'ADMIN',
  '/community': 'PARISH',
  '/leader': 'LEADER',
  '/material-officer': 'MO',
}

/**
 * Trang 403 — toàn màn hình tối như bản thiết kế Pen "Không Đủ Quyền — 403".
 * Không dùng sidebar: người dùng vào sai khu vực cần thấy ngay mình đang ở đâu,
 * vai gì, và những khu vực mình được phép vào.
 */
export function Forbidden() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  // `/seasons` mở cho mọi vai đã đăng nhập — an toàn để lấy nhãn mùa ở thanh trên.
  const { data: seasons = [] } = useSeasons()
  const season = seasons.find((item) => item.status === 'ACTIVE') ?? seasons[0]

  const home = user ? roleHomePath(user.role) : '/login'
  const roleLabel = user
    ? t(user.rawRole ? `role.be.${user.rawRole}` : `role.${user.role}`, { defaultValue: user.role })
    : ''

  const needRole =
    Object.entries(NEED_ROLE).find(([area]) => pathname.startsWith(area))?.[1] ??
    t('error.forbiddenNeedAny', { defaultValue: 'ADMIN' })

  const initial = (user?.name ?? '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(-2)
    .map((word) => word[0])
    .join('')
    .toUpperCase()

  const suggestions = errorLinks(user?.role, pathname)

  return (
    <main className="relative flex min-h-screen flex-col overflow-hidden bg-[#06281B]">
      <div className="pointer-events-none absolute left-[-200px] top-[-260px] size-[820px] rounded-full bg-[#0E7A4659] blur-[65px]" />
      <div className="pointer-events-none absolute left-[1020px] top-[420px] size-[560px] rounded-full bg-[#E9B9491F] blur-[60px]" />
      <div className="pointer-events-none absolute left-[420px] top-[600px] size-[700px] rounded-full bg-[#127D5129] blur-[60px]" />

      <div className="pointer-events-none absolute inset-x-0 top-[560px] flex h-[340px] flex-col justify-end overflow-hidden">
        {FLOOR.map((color) => (
          <div key={color} className="h-px w-full shrink-0" style={{ backgroundColor: color }} />
        ))}
      </div>

      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {PARTICLES.map((dot) => (
          <span
            key={`${dot.left}-${dot.top}`}
            className="absolute rounded-full bg-[#8FE0B4]"
            style={{ width: dot.size, height: dot.size, left: dot.left, top: dot.top, opacity: dot.opacity }}
          />
        ))}
      </div>

      <header className="relative z-10 flex w-full items-center justify-between px-9 py-5">
        <button type="button" onClick={() => navigate(home)} className="flex items-center gap-[11px]">
          <span className="grid size-9 place-items-center rounded-[11px] border border-[#FFFFFF1F] bg-[#FFFFFF14]">
            <Church className="size-[17px] text-[#F2D07A]" aria-hidden />
          </span>
          <span className="flex flex-col items-start gap-px">
            <span className="text-[12.5px] font-extrabold tracking-[0.7px] text-white">GROTTOWORKS</span>
            <span className="font-mono text-[7.5px] font-semibold tracking-[1.7px] text-[#7FA391]">
              {t('error.parishLabel', { defaultValue: 'GIÁO XỨ TÂN ĐỊNH' })}
            </span>
          </span>
        </button>
        <div className="flex items-center gap-[8px]">
          {season && (
            <div className="flex items-center gap-[7px] rounded-[9px] border border-[#FFFFFF1A] bg-[#FFFFFF0A] px-[10px] py-[5px]">
              <span className="font-mono text-[8px] font-bold tracking-[1px] text-[#7FA391]">
                {season.name.toUpperCase()}
              </span>
              <span className="text-[10px] font-semibold text-[#F2D07A]">
                {t(`status.${season.status}`, { defaultValue: season.status })}
              </span>
            </div>
          )}
          <button
            type="button"
            onClick={() => navigate(home)}
            className="flex h-[34px] items-center gap-[7px] rounded-[10px] border border-[#FFFFFF24] bg-[#FFFFFF14] px-[13px] text-[11px] font-bold text-white transition-colors hover:bg-[#FFFFFF24]"
          >
            <ArrowLeft className="size-[13px]" aria-hidden />
            {t('error.backHome')}
          </button>
        </div>
      </header>

      <div className="relative z-10 flex flex-1 flex-col items-center justify-center px-6 pb-16 text-center">
        <span className="flex items-center gap-[7px] rounded-full border border-[#FFFFFF1F] bg-[#FFFFFF0F] px-[11px] py-[5px]">
          <span className="size-[5px] rounded-full bg-[#E88B5A]" />
          <span className="font-mono text-[9px] font-bold tracking-[1.6px] text-[#F2D07A]">
            {t('error.forbiddenCode', { defaultValue: 'LỖI 403 · KHÔNG ĐỦ QUYỀN' })}
          </span>
        </span>

        <div className="relative mt-[16px] h-[174px] w-[520px] max-w-full">
          <div className="pointer-events-none absolute left-[170px] top-[-30px] size-[180px] rounded-full bg-[#7A3B1F40] blur-[30px]" />
          <span className="absolute inset-x-0 top-0 text-center text-[132px] font-extrabold leading-[145px] tracking-[-6px] text-white">
            403
          </span>
        </div>

        <div className="flex flex-col items-center gap-[10px]">
          <h1 className="text-[34px] font-extrabold leading-[37px] tracking-[-1.1px] text-white">
            {t('error.forbiddenTitle', { defaultValue: 'Không đủ quyền truy cập' })}
          </h1>
          <p className="w-[520px] max-w-full text-[12.5px] leading-[22px] text-[#A8C4B4]">
            {t('error.forbiddenLongSub')}
          </p>
        </div>

        {user && (
          <section className="mt-[16px] flex w-[560px] max-w-full flex-col overflow-hidden rounded-[16px] border border-[#FFFFFF1A] bg-[#FFFFFF0A]">
            <div className="flex w-full items-center justify-between border-b border-[#FFFFFF14] px-[14px] py-[10px]">
              <span className="font-mono text-[8.5px] font-bold tracking-[1.2px] text-[#7FA391]">
                {t('error.forbiddenPanelHead', { defaultValue: 'QUYỀN TRUY CẬP YÊU CẦU' })}
              </span>
              <span className="flex items-center gap-[5px] rounded-full bg-[#E88B5A26] px-[8px] py-[3px]">
                <Lock className="size-[9px] text-[#E8A57F]" aria-hidden />
                <span className="font-mono text-[8px] font-bold tracking-[1px] text-[#E8A57F]">
                  {t('error.forbiddenDenied', { defaultValue: 'BỊ TỪ CHỐI' })}
                </span>
              </span>
            </div>
            <div className="flex w-full items-center gap-[8px] px-[14px] py-[11px]">
              <span className="grid size-[30px] shrink-0 place-items-center rounded-[9px] bg-[#0A5C36] text-[10px] font-extrabold text-[#F2D07A]">
                {initial || '?'}
              </span>
              <div className="flex min-w-0 flex-1 flex-col gap-px text-left">
                <span className="truncate text-[10.5px] font-bold text-[#E8F5EC]">
                  {user.name}
                  {roleLabel ? ` · ${roleLabel}` : ''}
                </span>
                <span className="truncate text-[9px] text-[#9DBBA9]">
                  {t('error.forbiddenRoleNote', { defaultValue: 'Vai trò hiện tại không có quyền quản trị hệ thống' })}
                </span>
              </div>
              <span className="flex shrink-0 items-center rounded-[7px] border border-[#FFFFFF1F] bg-[#FFFFFF0F] px-[9px] py-[4px]">
                <span className="font-mono text-[8px] font-bold tracking-[0.8px] text-[#F2D07A]">
                  {t('error.forbiddenNeed', { role: needRole, defaultValue: 'Cần: {{role}}' })}
                </span>
              </span>
            </div>
          </section>
        )}

        <div className="mt-[6px] flex items-center gap-[10px] pt-[6px]">
          <button
            type="button"
            onClick={() => navigate(home)}
            className="flex h-11 items-center gap-2 rounded-[12px] bg-[#E9B949] px-5 text-[12.5px] font-extrabold text-[#06281B] shadow-[0px_8px_24px_#E9B9494D] transition-colors hover:bg-[#F2D07A]"
          >
            <Home className="size-[15px]" aria-hidden />
            {t('error.backHome')}
          </button>
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="flex h-11 items-center gap-2 rounded-[12px] border border-[#FFFFFF24] bg-[#FFFFFF0F] px-[18px] text-[12px] font-bold text-[#E8F5EC] transition-colors hover:bg-[#FFFFFF1A]"
          >
            <ArrowLeft className="size-[14px]" aria-hidden />
            {t('error.backPrevious', { defaultValue: 'Quay lại trang trước' })}
          </button>
        </div>

        <div className="mt-3 flex flex-col items-center gap-[9px] pt-[14px]">
          <span className="font-mono text-[8.5px] font-semibold tracking-[1.5px] text-[#5F8271]">
            {t('error.forbiddenAllowed', { defaultValue: 'KHU VỰC BẠN ĐƯỢC PHÉP' })}
          </span>
          <div className="flex flex-wrap items-center justify-center gap-[10px]">
            {suggestions.map(({ key, icon: Icon, labelKey, to }) => (
              <button
                key={key}
                type="button"
                onClick={() => navigate(to)}
                className="flex h-[34px] items-center gap-[7px] rounded-[10px] border border-[#FFFFFF17] bg-[#FFFFFF0A] px-[13px] text-[11px] font-semibold text-[#B9D2C4] transition-colors hover:bg-[#FFFFFF14]"
              >
                <Icon className="size-[13px] text-[#7FBFA0]" aria-hidden />
                {t(labelKey)}
              </button>
            ))}
          </div>
          <span className="mt-1 flex h-[26px] items-center rounded-full border border-[#FFFFFF14] bg-[#FFFFFF08] px-[11px]">
            <span className="font-mono text-[9px] tracking-[0.4px] text-[#6E8C7C]">
              {t('error.forbiddenPath', {
                path: pathname,
                role: needRole,
                defaultValue: 'GET {{path}} · yêu cầu quyền {{role}}',
              })}
            </span>
          </span>
        </div>
      </div>

      <footer className="relative z-10 flex items-center justify-center gap-[10px] py-5">
        <span className="font-mono text-[9px] font-bold tracking-[1.6px] text-[#5F8271]">GROTTOWORKS</span>
        <span className="size-[3px] rounded-full bg-[#3E5C4C]" />
        <span className="text-[9.5px] text-[#5F8271]">
          {t('error.footer', { defaultValue: 'Giáo xứ Tân Định · Mùa Giáng sinh 2026' })}
        </span>
      </footer>
    </main>
  )
}
