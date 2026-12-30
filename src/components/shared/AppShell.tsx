import { useParishName } from '@/features/parish/useParishName'
import { useCommunities } from '@/features/communities/api'
import { useMemo, useState } from 'react'
import type { CSSProperties } from 'react'
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useQuery } from '@tanstack/react-query'
import {
  LogOut, LayoutDashboard, Calendar, MapPin, Users, ShoppingCart, LifeBuoy,
  ListChecks, FileText, ClipboardList, ClipboardCheck, UserPlus, Inbox, Clock,
  Package, Gift, Backpack, Boxes, Church, Tags, Star, History, Database,
  MapPinned, Info, Bell, PanelLeftClose, PanelLeftOpen, ChevronRight, Wallet,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useAuth } from '@/lib/auth'
import { api } from '@/lib/api'
import { roleHomePath } from '@/lib/roles'
import { SeasonProvider, SeasonSelect } from '@/features/season/season-context'
import { SeasonCloseoutBanner } from '@/features/season/components/SeasonCloseoutBanner'
import { useUnreadNotificationCount } from '@/features/notifications/api'
import { NAV, NAV_ALIASES } from './nav-config'
import { resolveActiveNavTo } from './nav-active'
import { NotificationsDropdown } from './NotificationsDropdown'
import { Avatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { Role } from '@/types'

// Icon lucide theo key `icon` trong nav-config.
export const ICONS: Record<string, LucideIcon> = {
  dashboard: LayoutDashboard, calendar: Calendar, areas: MapPin, users: Users,
  cart: ShoppingCart, lifebuoy: LifeBuoy, checklist: ListChecks, reports: FileText,
  tasks: ClipboardList, inbox: Inbox, clock: Clock, materials: Package,
  gift: Gift, borrowed: Backpack, boxes: Boxes, accounts: Users,
  church: Church, tags: Tags, star: Star, history: History, backup: Database,
  assign: UserPlus, confirm: ClipboardCheck, map: MapPinned, bell: Bell,
  wallet: Wallet,
}

/** Khoá localStorage cho trạng thái thu gọn sidebar (yêu cầu UI 05/11/2026). */
const SIDEBAR_KEY = 'grotto-sidebar-collapsed'

export function AppShell({ role }: { role?: Role }) {
  const parishName = useParishName()
  const { user, logout } = useAuth()
  const { data: communities = [] } = useCommunities({
    parishId: user?.parishId,
    enabled: Boolean(user?.communityId),
  })
  const organizationName = user?.communityId
    ? communities.find((community) => community.id === user.communityId)?.name
    : parishName
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const r: Role = role ?? user?.role ?? 'COMMUNITY'
  const groups = NAV[r]
  const flat = useMemo(() => groups.flatMap((g) => g.items), [groups])
  // 03/12/2026: CHỈ một mục sáng — mục khớp path cụ thể nhất (trước đây mục cha sáng cùng mục con
  // vì `NavLink` so prefix, vd "Kho tổng" + "Phát hành"). Trang không có mục riêng → `NAV_ALIASES`.
  const activeTo = useMemo(
    () =>
      resolveActiveNavTo(flat, pathname, {
        homePath: roleHomePath(r),
        aliases: NAV_ALIASES[r] ?? [],
      }),
    [flat, pathname, r],
  )

  // Khung chọn mùa chỉ đặt ở 3 role vận hành theo mùa; PARISH quản lý mùa ở
  // trang "Mùa Giáng sinh" nên không cần.
  const showSeasonPicker = r === 'PARISH' || r === 'COMMUNITY' || r === 'LEADER' || r === 'MO'

  // Badge điều hướng:
  // - purchases: endpoint THẬT (chỉ PARISH/LEADER/MO đọc được → ADMIN không bật,
  //   tránh 403 mọi trang).
  // - support: chưa nối badge (có thể đếm bằng `GET /support-requests?status=OPEN&size=1`
  //   lấy page.totalItems) → hiện giữ 0.
  const canReadPurchases =
    r === 'PARISH' || r === 'COMMUNITY' || r === 'LEADER' || r === 'MO'
  const { data: pendingPurchases = [] } = useQuery({
    queryKey: ['purchaseRequests', 'pendingApproval', user?.id, user?.role, user?.communityId],
    enabled: canReadPurchases,
    queryFn: () =>
      api<{ id: string }[]>('/api/v1/purchase-requests?status=PENDING_APPROVAL&size=50'),
  })

  // Badge "Thông báo" = số thông báo chưa đọc theo server (NotificationAudit);
  // bấm "Đọc tất cả" ở chuông là badge về 0 sau khi query invalidate.
  const { data: unreadCount = 0 } = useUnreadNotificationCount()

  const badgeCount = (kind?: 'support' | 'purchases' | 'notifications') =>
    kind === 'purchases'
      ? pendingPurchases.length
      : kind === 'notifications'
        ? unreadCount
        : 0

  // Crumb: đúng mục nav đang sáng (cùng nguồn với sidebar), không có → tên app.
  const crumb = useMemo(() => {
    const hit = flat.find((i) => i.to === activeTo)
    return hit ? t(hit.label) : t('app.name')
  }, [flat, activeTo, t])

  const delayOf = (to: string) => Math.min(flat.findIndex((i) => i.to === to), 14)

  // Sidebar thu gọn: nhớ lựa chọn giữa các lần mở (yêu cầu UI 05/11/2026).
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem(SIDEBAR_KEY) === '1'
    } catch {
      return false
    }
  })
  const toggleSidebar = () => {
    setCollapsed((prev) => {
      const next = !prev
      try {
        localStorage.setItem(SIDEBAR_KEY, next ? '1' : '0')
      } catch {
        // Chế độ riêng tư / quota đầy — chỉ mất phần nhớ trạng thái.
      }
      return next
    })
  }

  return (
    <SeasonProvider scoped={showSeasonPicker}>
      {/* Khung cao đúng màn hình: sidebar + header đứng yên, chỉ vùng main cuộn.
          Trước đây để min-h-screen nên trang dài (6 màn chart) đẩy cả header đi. */}
      <div className="flex h-screen overflow-hidden bg-[#F4F6F1]" data-sidebar-collapsed={collapsed}>
        {/* SIDEBAR — số đo/màu lấy đúng từ bản thiết kế Pen (KHOA.pen) */}
        <aside
          className={cn(
            'sticky top-0 flex h-screen shrink-0 flex-col justify-start overflow-hidden bg-[#06281B] transition-[width] duration-200',
            collapsed ? 'w-[76px]' : 'w-[248px]',
          )}
        >
          <div
            className="pointer-events-none absolute left-[-120px] top-[520px] size-[340px] rounded-full bg-[#0E7A4626] blur-[45px]"
            aria-hidden
          />

          <div
            className={cn(
              'relative z-[1] flex shrink-0 items-center gap-[11px] pb-[18px] pt-[22px]',
              collapsed ? 'justify-center px-0' : 'px-[18px]',
            )}
          >
            <div className="grid size-[38px] shrink-0 place-items-center rounded-[12px] border border-[#E9B94959] bg-[#0A5C36]">
              <Church className="size-[18px] text-[#E9B949]" aria-hidden />
            </div>
            {!collapsed && (
              <div className="flex min-w-0 flex-col gap-px">
                <span className="truncate text-[14.5px] font-extrabold tracking-[-0.2px] text-white">
                  GrottoWorks
                </span>
                <span className="truncate text-[11px] text-[#8FAF9D]">{organizationName ?? t('app.parish')}</span>
              </div>
            )}
          </div>

          <div className="h-px w-full shrink-0 bg-white/[0.08]" aria-hidden />

          <nav
            className={cn(
              'sidebar-scroll relative z-[3] flex flex-1 flex-col gap-[2px] overflow-y-auto py-[14px]',
              collapsed ? 'items-center px-2' : 'px-3',
            )}
          >
            {groups.map((g) => (
              <div key={g.section || 'main'} className={cn('flex w-full flex-col gap-[2px]', collapsed && 'items-center')}>
                {g.section && !collapsed && (
                  <p className="w-full px-[11px] font-mono text-[10px] font-semibold uppercase leading-[21px] tracking-[1.6px] text-[#5F8271]">
                    {t(g.section)}
                  </p>
                )}
                {g.items.map((item) => {
                  const n = item.badge ? badgeCount(item.badge) : 0
                  const Icon = item.icon ? ICONS[item.icon] : undefined
                  const isActive = item.to === activeTo
                  return (
                    <Link
                      key={item.to}
                      to={item.to}
                      title={t(item.label)}
                      aria-current={isActive ? 'page' : undefined}
                      data-active={isActive ? 'true' : undefined}
                      style={{ '--d': delayOf(item.to) } as CSSProperties}
                      className={cn(
                        'relative flex h-[37px] w-full shrink-0 items-center gap-[10px] rounded-[10px] transition-colors',
                        collapsed ? 'justify-center px-0' : 'px-[11px]',
                        isActive ? 'bg-white/[0.08]' : 'hover:bg-white/[0.04]',
                      )}
                    >
                      {isActive && (
                        <span
                          aria-hidden
                          className="absolute left-0 top-[10px] h-[17px] w-[3px] rounded-[2px] bg-[#E9B949]"
                        />
                      )}
                      {Icon && (
                        <Icon
                          className={cn('size-[15px] shrink-0', isActive ? 'text-white' : 'text-[#A8C4B4]')}
                          aria-hidden
                        />
                      )}
                      {!collapsed && (
                        <span
                          className={cn(
                            'flex-1 truncate text-[12.5px] leading-4',
                            isActive ? 'font-bold text-white' : 'font-medium text-[#A8C4B4]',
                          )}
                        >
                          {t(item.label)}
                        </span>
                      )}
                      {n > 0 &&
                        (collapsed ? (
                          <span
                            aria-hidden
                            className="absolute right-1.5 top-1.5 size-1.5 rounded-full bg-[#E9B949]"
                          />
                        ) : (
                          <span className="rounded-full bg-[#E9B949] px-1.5 py-0.5 text-[10px] font-bold text-[#06281B]">
                            {n}
                          </span>
                        ))}
                    </Link>
                  )
                })}
              </div>
            ))}
          </nav>

          {/* Thẻ ghi chú role — bản thiết kế: khối "QUẢN TRỊ HỆ THỐNG" ở chân sidebar */}
          {!collapsed && (
            <div className="relative z-[5] flex w-full shrink-0 flex-col gap-[7px] p-[12px]">
              <div className="flex w-full flex-col gap-[7px] border border-white/10 bg-white/[0.06] p-3">
                <p className="flex w-full items-center gap-1.5">
                  <Info className="size-3 shrink-0 text-[#E9B949]" aria-hidden />
                  <span className="truncate font-mono text-[9.5px] font-bold uppercase tracking-[1.2px] text-[#E9B949]">
                    {t(`role.${r}`)}
                  </span>
                </p>
                <p className="w-full text-[10.5px] leading-4 text-[#9DBBA9]">
                  {t(`shell.roleNote.${r}`)}
                </p>
              </div>
            </div>
          )}

          {/* Thu gọn / mở rộng sidebar — nhớ lựa chọn ở localStorage. */}
          <div className="shrink-0 border-t border-white/[0.08] p-2">
            <button
              type="button"
              onClick={toggleSidebar}
              aria-expanded={!collapsed}
              aria-label={collapsed ? t('shell.expandSidebar') : t('shell.collapseSidebar')}
              title={collapsed ? t('shell.expandSidebar') : t('shell.collapseSidebar')}
              className={cn(
                'flex w-full items-center gap-2 rounded-md py-2 text-[11px] font-semibold text-[#97AB9E] transition-colors hover:bg-white/[0.06] hover:text-white',
                collapsed ? 'justify-center px-0' : 'px-3',
              )}
            >
              {collapsed ? (
                <PanelLeftOpen className="size-4 shrink-0" aria-hidden />
              ) : (
                <>
                  <PanelLeftClose className="size-4 shrink-0" aria-hidden />
                  <span className="truncate">{t('shell.collapseSidebar')}</span>
                </>
              )}
            </button>
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          {/* HEADER — 62px, breadcrumb mono, chuông + người dùng theo bản thiết kế */}
          <header className="sticky top-0 z-20 flex h-[62px] shrink-0 items-center justify-between border-b border-[#E3EAE0] bg-white px-[22px]">
            <div className="flex items-center gap-[7px] font-mono text-[10.5px] uppercase tracking-[1.3px]">
              <span className="font-bold text-[#0A5C36]">{t('app.name')}</span>
              <ChevronRight className="size-3 text-[#C3D2C7]" aria-hidden />
              <span className="font-medium text-[#8AA298]">{crumb}</span>
            </div>
            <div className="flex items-center gap-[6px]">
              {showSeasonPicker && <SeasonSelect />}
              <div className="grid size-[34px] place-items-center rounded-[10px] bg-[#F6F8F4]">
                <NotificationsDropdown />
              </div>
              <Link to="/profile" className="flex items-center gap-[9px] pl-2 pr-1 transition-colors hover:opacity-80">
                <span className="h-[26px] w-px bg-[#E3EAE0]" aria-hidden />
                <Avatar name={user?.name ?? ''} hue={user?.avatarHue} />
                <span className="hidden flex-col gap-px md:flex">
                  <span className="block max-w-40 truncate text-[11.5px] font-bold text-[#0B2E1F]">
                    {user?.name}
                  </span>
                  <span className="block max-w-40 truncate text-[10px] text-[#8AA298]">
                    {user ? t(`role.${user.role}`) : ''}
                  </span>
                </span>
              </Link>
              <Button
                variant="ghost"
                size="icon"
                className="size-[34px] rounded-[10px] bg-[#F6F8F4] hover:bg-[#ECF1E9]"
                aria-label={t('common.logout')}
                title={t('common.logout')}
                onClick={() => {
                  void logout()
                  navigate('/login', { replace: true })
                }}
              >
                <LogOut className="size-4 text-[#5C7468]" />
              </Button>
            </div>
          </header>
          <main className="min-h-0 flex-1 overflow-y-auto bg-[#F4F6F1] p-6">
            <SeasonCloseoutBanner />
            <Outlet />
          </main>
        </div>
      </div>
    </SeasonProvider>
  )
}
