import { withWarehouseScope } from '@/features/warehouse/scope'
import { Suspense, lazy, useEffect } from 'react'
import type { ComponentType } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { AppShell } from '@/components/shared/AppShell'
import { NAV } from '@/components/shared/nav-config'
import { RequireRole } from '@/routes/RequireRole'
import { AuthProvider, useAuth } from '@/lib/auth'
import { roleHomePath, rolePrefix } from '@/lib/roles'
import { ToastProvider } from '@/components/ui/toast'
import { Card } from '@/components/ui/card'
import type { Role } from '@/types'

const Login = lazy(() => import('@/pages/Login'))
const NotFound = lazy(() => import('@/pages/NotFound'))
const Profile = lazy(() => import('@/pages/Profile'))
const Landing = lazy(() => import('@/features/landing/LandingPage'))
const Register = lazy(() => import('@/features/landing/RegisterPage'))
const UserRegister = lazy(() => import('@/pages/Register'))
const TemplateAdminPage = lazy(() => import('@/features/designAssets/pages/TemplateAdminPage'))
const ForgotPassword = lazy(() => import('@/pages/ForgotPassword'))
const ResetPassword = lazy(() => import('@/pages/ResetPassword'))
const VolunteerNotice = lazy(() => import('@/pages/VolunteerNotice'))
const SeasonListPage = lazy(() => import('@/features/season/pages/SeasonListPage'))
const AreaListPage = lazy(() => import('@/features/areas/pages/AreaListPage'))
const TaskListPage = lazy(() => import('@/features/tasks/pages/TaskListPage'))
const TaskDetailPage = lazy(() => import('@/features/tasks/pages/TaskDetailPage'))
const VolunteerListPage = lazy(() => import('@/features/volunteers/pages/VolunteerListPage'))
const VolunteerDetailPage = lazy(() => import('@/features/volunteers/pages/VolunteerDetailPage'))
const RegsApprovalPage = lazy(() => import('@/features/volunteerRegs/pages/RegsApprovalPage'))
const SupportListPage = lazy(() => import('@/features/support/pages/SupportListPage'))
const MaterialCategoriesPage = lazy(() => import('@/features/materials/pages/MaterialCategoriesPage'))
const MaterialListPage = lazy(() => import('@/features/materials/pages/MaterialListPage'))
const MaterialInventoryPage = lazy(() => import('@/features/materials/pages/MaterialInventoryPage'))
const ParishInventoryPage = lazy(() => import('@/features/warehouse/pages/ParishInventoryPage'))
const DistributionListPage = lazy(() => import('@/features/warehouse/pages/DistributionListPage'))
const SeasonMaterialNeedsPage = lazy(() => import('@/features/materials/pages/SeasonMaterialNeedsPage'))
const PurchaseDetailPage = lazy(() => import('@/features/purchases/pages/PurchaseDetailPage'))
const PurchaseListPage = lazy(() => import('@/features/purchases/pages/PurchaseListPage'))
const CommitteeApprovalPage = lazy(() => import('@/features/purchases/pages/CommitteeApprovalPage'))
const DonationListPage = lazy(() => import('@/features/donations/pages/DonationListPage'))
const BorrowedListPage = lazy(() => import('@/features/borrowed/pages/BorrowedListPage'))
const AllocationPage = lazy(() => import('@/features/allocations/pages/AllocationPage'))
const TimesheetPage = lazy(() => import('@/features/timesheets/pages/TimesheetPage'))
const ChecklistPage = lazy(() => import('@/features/checklist/pages/ChecklistPage'))
const ReportPage = lazy(() => import('@/features/reports/pages/ReportPage'))
const MaterialReportsPage = lazy(() => import('@/features/materialReports/pages/MaterialReportsPage'))
const StocktakePage = lazy(() => import('@/features/stocktake/pages/StocktakePage'))
const ParishReturnPage = lazy(() => import('@/features/warehouse/pages/ParishReturnPage'))
const MaterialReceiptsPage = lazy(() => import('@/features/support/pages/MaterialReceiptsPage'))
const CommitteeOverview = lazy(() => import('@/features/dashboards/CommitteeOverview'))
const LeaderOverview = lazy(() => import('@/features/dashboards/LeaderOverview'))
const OfficerOverview = lazy(() => import('@/features/dashboards/OfficerOverview'))
const ParishOverview = lazy(() => import('@/features/dashboards/ParishOverview'))
const AccountsPage = lazy(() => import('@/features/parish/pages/AccountsPage'))
const CommunitiesPage = lazy(() => import('@/features/parish/pages/CommunitiesPage'))
const CategoriesPage = lazy(() => import('@/features/parish/pages/CategoriesPage'))
const PointRulesPage = lazy(() => import('@/features/parish/pages/PointRulesPage'))
const NotificationsPage = lazy(() => import('@/features/parish/pages/NotificationsPage'))
const RoleNotificationsPage = lazy(() => import('@/features/notifications/pages/NotificationsPage'))
const ActivityPage = lazy(() => import('@/features/parish/pages/ActivityPage'))
const BackupPage = lazy(() => import('@/features/parish/pages/BackupPage'))
const BuilderPage = lazy(() => import('@/features/builder/pages/BuilderPage'))
const FinancePage = lazy(() => import('@/features/finance/pages/FinancePage'))
const FinanceStatementPage = lazy(() => import('@/features/finance/pages/FinanceStatementPage'))
const GrottoDesignerPage = lazy(() => import('@/features/designer/pages/GrottoDesignerPage'))

// Trang tháº­t theo route `to` cá»§a nav-config; má»¥c chÆ°a cÃ³ â†’ Placeholder.
// Task 5+ thÃªm dáº§n vÃ o map nÃ y (pattern lazy page).
const ScopedInventory = withWarehouseScope(ParishInventoryPage)
const ScopedDistributions = withWarehouseScope(DistributionListPage)
const ScopedReturns = withWarehouseScope(ParishReturnPage)

const PAGES: Record<string, ComponentType> = {
  '/community/personnel': lazy(() => import('@/features/personnel/PersonnelPage')),
  '/community-coordinator/personnel': lazy(() => import('@/features/personnel/PersonnelPage')),
  '/community-coordinator/areas': AreaListPage,
  '/community-coordinator/checklist': ChecklistPage,
  '/community-coordinator/purchases': CommitteeApprovalPage,
  '/community-coordinator/warehouse': ScopedInventory,
  '/community-coordinator/warehouse/distributions': ScopedDistributions,
  '/community-coordinator/warehouse/returns': ScopedReturns,
  '/community-coordinator/notifications': RoleNotificationsPage,
  // Admin (hệ thống) chỉ xem mùa → mùa nằm trong tab của hub "Giáo xứ & cộng đoàn"
  // (URL cũ `/parish/seasons` xử lý ở DYNAMIC bên dưới).
  '/community/seasons': SeasonListPage,
  '/community/areas': AreaListPage,
    '/leader/tasks': TaskListPage,
  '/leader/volunteers': VolunteerListPage,
  '/community/volunteers': VolunteerListPage,
  '/leader/regs': RegsApprovalPage,
  '/leader/support': SupportListPage,
  '/community/support': SupportListPage,
  '/material-officer/support': SupportListPage,
  '/material-officer/categories': MaterialCategoriesPage,
  '/material-officer/materials': MaterialListPage,
  '/material-officer/inventory': MaterialInventoryPage,
  '/material-officer/distributions': ScopedDistributions,
  '/material-officer/returns': ScopedReturns,
  '/community/warehouse': ScopedInventory,
  '/community/warehouse/distributions': ScopedDistributions,
  '/community/warehouse/returns': ScopedReturns,
  '/community/stocktake': StocktakePage,
  '/community/purchases': CommitteeApprovalPage,
  '/community/donations': DonationListPage,
  // 26/11/2026: minh bạch tiền — tách mua vật tư vs quyên góp (không có sổ quỹ, chỉ đối chiếu).
  '/community/finance': FinancePage,
  // 03/12/2026: catalog model 3D do ban hành giáo quản lý.
  '/community/templates': TemplateAdminPage,
  '/material-officer/material-reports': MaterialReportsPage,
  '/material-officer/support-materials': MaterialReceiptsPage,
  '/material-officer/material-needs': SeasonMaterialNeedsPage,
  '/material-officer/purchases': PurchaseListPage,
  '/material-officer/finance': FinanceStatementPage,
  // BE: POST /purchase-requests/{id}/approve|reject chỉ cho LEADER, và ADMIN
  // không đọc được danh sách (403) → trang duyệt đặt ở nhánh /leader.
  '/leader/purchases': CommitteeApprovalPage,
  '/leader/finance': FinanceStatementPage,
  '/material-officer/donations': DonationListPage,
  '/material-officer/borrowed': BorrowedListPage,
  '/material-officer/allocations': AllocationPage,
  '/leader/timesheets': TimesheetPage,
  '/leader/checklist': ChecklistPage,
  '/community/checklist': ChecklistPage,
  '/community/reports': ReportPage,
  '/parish/accounts': AccountsPage,
  '/parish/communities': CommunitiesPage,
  '/parish/categories': CategoriesPage,
  // 03/12/2026: mục nav "Catalog mẫu 3D" — phải khai ở PAGES, nếu chỉ khai trong DYNAMIC thì
  // route tĩnh sinh từ nav-config (map trước) sẽ thắng và hiển thị Placeholder "Đang xây dựng".
  '/parish/templates': TemplateAdminPage,
  '/parish/point-rules': PointRulesPage,
  '/parish/notifications': NotificationsPage,
  '/community/notifications': RoleNotificationsPage,
  '/leader/notifications': RoleNotificationsPage,
  '/material-officer/notifications': RoleNotificationsPage,
  '/parish/activity': ActivityPage,
  '/parish/backup': BackupPage,
}

// Route cÃ³ param â€” nav-config khÃ´ng mÃ´ táº£ Ä‘Æ°á»£c, khai bÃ¡o tÆ°á»ng minh theo role
// (page tá»± Ä‘á»c useParams/useLocation Ä‘á»ƒ biáº¿t ngá»¯ cáº£nh mount).
const DYNAMIC: Partial<Record<Role, { path: string; Page: ComponentType }[]>> = {
  // COMMUNITY: `/areas` là URL cũ/link từ form khu vực → cùng màn danh sách khu vực.
  COMMUNITY: [{ path: 'areas', Page: AreaListPage }, { path: 'purchases/:id', Page: PurchaseDetailPage }],
  MO: [
    { path: 'purchases/:id', Page: PurchaseDetailPage },
  ],
  LEADER: [
    { path: 'purchases/:id', Page: PurchaseDetailPage },
    { path: 'tasks/:id', Page: TaskDetailPage },
    { path: 'volunteers/:id', Page: VolunteerDetailPage },
    { path: 'areas/:id/design', Page: LegacyDesignRedirect },
    // 3D Layer Builder (giai đoạn A) — chỉ LEADER, giữ nguyên chính sách quyền hiện có.
    { path: 'areas/:id/builder', Page: BuilderPage },
    // Designer 2D (phác thảo mặt bằng + BOM) — module riêng của main.
    { path: 'areas/:areaId/designer', Page: GrottoDesignerPage },
  ],
  PARISH: [
    // 26/11/2026: sơ đồ khuôn viên đã gộp vào UI khu vực → URL cũ chuyển về danh sách khu.
    { path: 'map', Page: LegacyCommunityMapRedirect },
    { path: 'areas/:id/tasks', Page: TaskListPage },
    { path: 'volunteers/:id', Page: VolunteerDetailPage },
    { path: 'areas/:areaId/designer', Page: GrottoDesignerPage },
    { path: 'purchases/:id', Page: PurchaseDetailPage },
  ],
  ADMIN: [
    { path: 'purchases/:id', Page: PurchaseDetailPage },
    // Bản đồ giáo xứ đã gộp vào tab Khu vực (26/11/2026).
    { path: 'communities/map', Page: LegacyParishMapRedirect },
    // URL cũ vẫn mở được → chuyển về hub đúng tab/trang con.
    { path: 'areas', Page: LegacyParishAreasRedirect },
    { path: 'map', Page: LegacyParishMapRedirect },
    { path: 'seasons', Page: LegacyParishSeasonsRedirect },
    { path: 'areas/:id/tasks', Page: TaskListPage },
    { path: 'areas/:id/design', Page: LegacyDesignRedirect },
    { path: 'areas/:areaId/designer', Page: GrottoDesignerPage },
  ],
}

// Retry mặc định của React Query là 3 lần + backoff (~7s): khi BE chưa chạy
// trang sẽ treo ở "Đang tải…" rất lâu. Giảm còn 1 lần, delay ngắn.
// staleTime 30s: điều hướng qua lại giữa các trang dùng chung dữ liệu danh mục
// (seasons / areas / users / communities) không phải gọi lại BE.
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      retryDelay: 300,
      staleTime: 30_000,
    },
  },
})
// URL cũ của admin: `/parish/areas` → tab "Khu vực công tác" trong hub,
// `/parish/map` → tab Khu vực (26/11/2026: tab sơ đồ đã gộp vào UI khu vực).
function LegacyParishAreasRedirect() {
  return <Navigate to="/parish/communities?tab=areas" replace />
}

// URL cũ `/parish/map` → tab "Sơ đồ giáo xứ" trong hub (26/11/2026: chỗ tải ảnh sơ đồ của ADMIN).
function LegacyParishMapRedirect() {
  return <Navigate to="/parish/communities?tab=map" replace />
}

// URL cũ `/community/map` của ban hành giáo → danh sách khu vực (đã có chế độ xem sơ đồ).
function LegacyCommunityMapRedirect() {
  return <Navigate to="/community/areas" replace />
}

// URL cũ `/parish/seasons` → tab "Mùa Giáng sinh" trong hub (12/11/2026).
function LegacyParishSeasonsRedirect() {
  return <Navigate to="/parish/communities?tab=seasons" replace />
}

function LegacyDesignRedirect() {
  const { id } = useParams()
  const { pathname } = useLocation()
  const prefix = pathname.startsWith('/parish') ? '/parish' : '/leader'
  return <Navigate to={`${prefix}/areas/${id}/builder`} replace />
}

const ROLES: Role[] = ['PARISH', 'COMMUNITY', 'LEADER', 'MO', 'ADMIN']

// Placeholder lazy cho má»i route con â€” Task 4+ thay báº±ng page tháº­t.
function Placeholder({ label }: { label: string }) {
  const { t } = useTranslation()
  return (
    <Card className="grid h-64 place-items-center border-dashed bg-card/60">
      <p className="lbl-mono px-6 text-center">
        {t('common.building')} â€” {t(label)}
      </p>
    </Card>
  )
}

// / â†’ landing cÃ´ng khai cho khÃ¡ch chÆ°a Ä‘Äƒng nháº­p, hoáº·c dashboard theo role.
function RootRedirect() {
  const { user, isPending } = useAuth()
  if (isPending) return null
  return user ? <Navigate to={roleHomePath(user.role)} replace /> : <Landing />
}

// /login khi Ä‘Ã£ cÃ³ phiÃªn â†’ tháº³ng dashboard role, khÃ´ng hiá»‡n form láº§n ná»¯a.
function LoginGate() {
  const { user, isPending } = useAuth()
  if (isPending) return null
  if (user) return <Navigate to={roleHomePath(user.role)} replace />
  return <Login />
}

// 401 giá»¯a phiÃªn (api.ts dispatch 'grotto:unauthorized') â†’ logout + vá» /login.
function SessionWatch() {
  const { logout } = useAuth()
  const navigate = useNavigate()
  const { pathname, search } = useLocation()
  useEffect(() => {
    const onExpired = () => {
      void logout()
      const from = pathname + search
      navigate('/login', {
        replace: true,
        state: from.startsWith('/login') ? undefined : { from },
      })
    }
    window.addEventListener('grotto:unauthorized', onExpired)
    return () => window.removeEventListener('grotto:unauthorized', onExpired)
  }, [logout, navigate, pathname, search])
  return null
}

// Má»—i role prefix má»™t layout route: RequireRole + AppShell, route con sinh
// tá»« nav-config (index = má»¥c dashboard cá»§a role Ä‘Ã³).
function roleRoutes(role: Role) {
  const prefix = `/${rolePrefix(role)}`
  const items = NAV[role].flatMap((g) => g.items)
  return (
    <Route
      key={role}
      path={prefix}
      element={
        <RequireRole roles={[role]}>
          <AppShell role={role} />
        </RequireRole>
      }
    >
      {/* Index = dashboard tháº­t cá»§a role (Task 10). Suspense cá»¥c bá»™ Ä‘á»ƒ
          lazy chunk chá»‰ che outlet, AppShell (nav) giá»¯ nguyÃªn â€” khÃ¡c vá»›i
          Suspense ngoÃ i Routes che luÃ´n cáº£ shell. */}
      <Route
        index
        element={
          role === 'COMMUNITY' ? <AreaListPage /> : role === 'PARISH' ? (
            <Suspense fallback={null}>
              <CommitteeOverview />
            </Suspense>
          ) : role === 'LEADER' ? (
            <Suspense fallback={null}>
              <LeaderOverview />
            </Suspense>
          ) : role === 'MO' ? (
            <Suspense fallback={null}>
              <OfficerOverview />
            </Suspense>
          ) : (
            <Suspense fallback={null}>
              <ParishOverview />
            </Suspense>
          )
        }
      />
      {items
        .filter((i) => i.to !== prefix)
        .map((i) => {
          const Page = PAGES[i.to]
          return (
            <Route
              key={i.to}
              path={i.to.slice(prefix.length + 1)}
              element={Page ? <Page /> : <Placeholder label={i.label} />}
            />
          )
        })}
      {(DYNAMIC[role] ?? []).map(({ path, Page }) => (
        <Route key={path} path={path} element={<Page />} />
      ))}
    </Route>
  )
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <AuthProvider>
          <BrowserRouter>
            <SessionWatch />
            <Suspense fallback={null}>
              <Routes>
                <Route path="/" element={<RootRedirect />} />
                <Route path="/login" element={<LoginGate />} />
                {/* Trang công khai: landing ở "/", đăng ký đồng hành "/register", tạo tài khoản "/register-account". */}
                <Route path="/register" element={<Register />} />
                <Route path="/register-account" element={<UserRegister />} />
                <Route path="/volunteer" element={<VolunteerNotice />} />


                <Route path="/forgot-password" element={<ForgotPassword />} />
                <Route path="/reset-password" element={<ResetPassword />} />
                {/* Alias tương thích link cũ (/join, /signup) ở landing + Login. */}
                <Route path="/join" element={<Register />} />
                <Route path="/signup" element={<UserRegister />} />
                {/* Hồ sơ cá nhân là trang riêng (có thanh trên + hero riêng như bản
                    thiết kế Pen), không nằm trong khung sidebar. */}
                <Route
                  path="/profile"
                  element={
                    <RequireRole roles={ROLES}>
                      <Profile />
                    </RequireRole>
                  }
                />
                {ROLES.map(roleRoutes)}
                <Route path="*" element={<NotFound />} />
              </Routes>
            </Suspense>
          </BrowserRouter>
        </AuthProvider>
      </ToastProvider>
    </QueryClientProvider>
  )
}
