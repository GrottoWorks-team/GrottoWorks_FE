import { useMemo, useState } from 'react'
import type { CSSProperties } from 'react'
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useQuery } from '@tanstack/react-query'
import {
  LogOut, LayoutDashboard, Calendar, MapPin, Users, ShoppingCart, LifeBuoy,
  ListChecks, FileText, ClipboardList, ClipboardCheck, UserPlus, Inbox, Clock,
  Package, Gift, Backpack, Boxes, UserCog, Church, Tags, Star, History, Database,
  MapPinned, Info, Bell, PanelLeftClose, PanelLeftOpen, Wallet,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useAuth } from '@/lib/auth'
import { api } from '@/lib/api'
import { roleHomePath } from '@/lib/roles'
import { SeasonProvider, SeasonSelect } from '@/features/season/season-context'
import { useUnreadNotificationCount } from '@/features/notifications/api'
import { NAV, NAV_ALIASES } from './nav-config'
import { resolveActiveNavTo } from './nav-active'
import { NotificationsDropdown } from './NotificationsDropdown'
import { Avatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { Role } from '@/types'

// Icon lucide theo key `icon` trong nav-config.
const ICONS: Record<string, LucideIcon> = {
  dashboard: LayoutDashboard, calendar: Calendar, areas: MapPin, users: Users,
  cart: ShoppingCart, lifebuoy: LifeBuoy, checklist: ListChecks, reports: FileText,
  tasks: ClipboardList, inbox: Inbox, clock: Clock, materials: Package,
  gift: Gift, borrowed: Backpack, boxes: Boxes, accounts: UserCog,
  church: Church, tags: Tags, star: Star, history: History, backup: Database,
  assign: UserPlus, confirm: ClipboardCheck, map: MapPinned, bell: Bell,
  wallet: Wallet,
}

/** Khoá localStorage cho trạng thái thu gọn sidebar (yêu cầu UI 05/11/2026). */
const SIDEBAR_KEY = 'grotto-sidebar-collapsed'

export function AppShell({ role }: { role?: Role }) {
  const { user, logout } = useAuth()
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
  const showSeasonPicker = r === 'COMMUNITY' || r === 'LEADER' || r === 'MATERIAL_OFFICER'

  // Badge điều hướng:
  // - purchases: endpoint THẬT (chỉ PARISH/LEADER/MO đọc được → ADMIN không bật,
  //   tránh 403 mọi trang).
  // - support: chưa nối badge (có thể đếm bằng `GET /support-requests?status=OPEN&size=1`
  //   lấy page.totalItems) → hiện giữ 0.
  const canReadPurchases =
    r === 'COMMUNITY' || r === 'LEADER' || r === 'MATERIAL_OFFICER'
  const { data: pendingPurchases = [] } = useQuery({
    queryKey: ['purchaseRequests', 'pendingApproval'],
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
      <div className="flex min-h-screen">
      <aside
        className={cn(
          'sticky top-0 flex h-screen shrink-0 flex-col border-r border-border bg-card transition-[width] duration-200',
          collapsed ? 'w-[76px]' : 'w-64',
        )}
      >
        <div
          className={cn(
            'flex items-center gap-3 border-b border-border py-5',
            collapsed ? 'justify-center px-0' : 'px-5',
          )}
        >
          <div className="grid size-11 shrink-0 place-items-center rounded-card bg-primary text-lg font-extrabold text-primary-foreground">
            G
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <p className="truncate text-base font-extrabold leading-tight tracking-tight text-foreground">
                {t('app.name')}
              </p>
              <p className="truncate text-xs text-muted-foreground">{t('app.parish')}</p>
            </div>
          )}
        </div>
        <nav className={cn('flex-1 space-y-5 overflow-y-auto py-4', collapsed ? 'px-2' : 'px-3')}>
          {groups.map((g) => (
            <div key={g.section || 'main'}>
              {g.section && !collapsed && (
                <p className="lbl-mono !mb-1.5 !px-3">{t(g.section)}</p>
              )}
              <div className="space-y-1">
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
                        'g-item relative flex items-center gap-2.5 rounded-md py-2 text-sm font-semibold transition-colors',
                        collapsed ? 'justify-center px-0' : 'px-3',
                        isActive
                          ? 'bg-primary text-primary-foreground'
                          : 'text-muted-foreground hover:bg-background hover:text-foreground',
                      )}
                    >
                      {Icon && <Icon className="size-4 shrink-0" aria-hidden />}
                      {!collapsed && <span className="flex-1 truncate">{t(item.label)}</span>}
                      {n > 0 &&
                        (collapsed ? (
                          <span
                            aria-hidden
                            className="absolute right-1.5 top-1.5 size-1.5 rounded-full bg-brand-gold"
                          />
                        ) : (
                          <span className="rounded-full bg-brand-gold px-1.5 py-0.5 text-[10px] font-bold text-foreground">
                            {n}
                          </span>
                        ))}
                    </Link>
                  )
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Ghi chú cuối sidebar: mục đích của role đang đăng nhập (ẩn khi thu gọn). */}
        {!collapsed && (
          <div className="shrink-0 border-t border-border p-3">
            <div className="rounded-card border border-brand-pine/15 bg-brand-pineLight px-3 py-2.5">
              <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-brand-pine">
                <Info className="size-3.5 shrink-0" aria-hidden />
                <span className="truncate">{t(`role.${r}`)}</span>
              </p>
              <p className="mt-1 text-xs leading-relaxed text-brand-pine/80">
                {t(`shell.roleNote.${r}`)}
              </p>
            </div>
          </div>
        )}

        {/* Thu gọn / mở rộng sidebar — nhớ lựa chọn ở localStorage. */}
        <div className="shrink-0 border-t border-border p-2">
          <button
            type="button"
            onClick={toggleSidebar}
            aria-expanded={!collapsed}
            aria-label={collapsed ? t('shell.expandSidebar') : t('shell.collapseSidebar')}
            title={collapsed ? t('shell.expandSidebar') : t('shell.collapseSidebar')}
            className={cn(
              'flex w-full items-center gap-2 rounded-md py-2 text-xs font-semibold text-muted-foreground transition-colors hover:bg-background hover:text-foreground',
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
        <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between border-b border-border bg-card px-6">
          <div className="lbl-mono flex items-center gap-2">
            <span className="text-primary">{t('app.name')}</span>
            <span aria-hidden>/</span>
            <span>{crumb}</span>
          </div>
          <div className="flex items-center gap-2">
            {showSeasonPicker && <SeasonSelect />}
            <NotificationsDropdown />
            <Link
              to="/profile"
              className="flex items-center gap-2.5 rounded-md py-1 pl-1 pr-2.5 transition-colors hover:bg-background"
            >
              <Avatar name={user?.name ?? ''} hue={user?.avatarHue} />
              <span className="hidden text-left md:block">
                <span className="block max-w-40 truncate text-sm font-semibold leading-tight text-foreground">
                  {user?.name}
                </span>
                <span className="block text-xs text-muted-foreground">
                  {user ? t(`role.${user.role}`) : ''}
                </span>
              </span>
            </Link>
            <Button
              variant="ghost"
              size="icon"
              aria-label={t('common.logout')}
              title={t('common.logout')}
              onClick={() => {
                void logout()
                navigate('/login', { replace: true })
              }}
            >
              <LogOut className="size-4 text-muted-foreground" />
            </Button>
          </div>
        </header>
        <main className="flex-1 p-6 md:p-8">
          <Outlet />
        </main>
      </div>
      </div>
    </SeasonProvider>
  )
}
