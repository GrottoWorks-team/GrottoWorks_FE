// Cấu hình sidebar theo role — label là i18n key (phẳng, dạng nav.<role>.<mục>).
// Route con khai báo ở đây được App.tsx sinh tự động thành lazy placeholder;
// Task 4+ thay dần bằng page thật (giữ nguyên `to`).
import type { Role } from '@/types'

export interface NavItem {
  label: string // i18n key
  to: string
  badge?: 'support' | 'purchases' | 'notifications'
  icon?: string // key trong ICONS của AppShell
}

export interface NavGroup {
  section: string // i18n key, '' = không có tiêu đề nhóm
  items: NavItem[]
}

/** Đường dẫn KHÔNG có mục menu riêng nhưng vẫn phải làm sáng đúng một mục. */
export interface NavAlias {
  /** Pattern, đoạn động viết `:id` (so khớp nguyên đoạn). */
  pattern: string
  /** `to` của mục menu cần làm sáng. */
  to: string
}

export const NAV: Record<Role, NavGroup[]> = {
  VOLUNTEER: [],
  COMMUNITY: [{ section: 'nav.section.overview', items: [
    { label: 'nav.community.areas', to: '/community-coordinator', icon: 'areas' },
    { label: 'personnel.title', to: '/community-coordinator/personnel', icon: 'users' },
    { label: 'nav.community.checklist', to: '/community-coordinator/checklist', icon: 'checklist' },
    { label: 'nav.community.purchases', to: '/community-coordinator/purchases', icon: 'cart', badge: 'purchases' },
    { label: 'nav.communityCoordinator.warehouse', to: '/community-coordinator/warehouse', icon: 'boxes' },
    { label: 'nav.community.distributions', to: '/community-coordinator/warehouse/distributions', icon: 'boxes' },
    { label: 'nav.community.returns', to: '/community-coordinator/warehouse/returns', icon: 'boxes' },
    { label: 'nav.community.notifications', to: '/community-coordinator/notifications', icon: 'bell' },
  ] }],
  PARISH: [
    {
      section: 'nav.section.overview',
      items: [
        { label: 'nav.community.dashboard', to: '/community', icon: 'dashboard' },
        { label: 'nav.community.seasons', to: '/community/seasons', icon: 'calendar' },
        { label: 'nav.community.areas', to: '/community/areas', icon: 'areas' },
        // 26/11/2026: "Bản đồ giáo xứ" đã gộp vào trang Khu vực (chế độ xem sơ đồ).
      ],
    },
    {
      section: 'nav.section.coordination',
      items: [
        { label: 'nav.community.volunteers', to: '/community/volunteers', icon: 'users' },
        { label: 'personnel.title', to: '/community/personnel', icon: 'users' },
        {
          label: 'nav.community.support',
          to: '/community/support',
          icon: 'lifebuoy',
          badge: 'support',
        },
      ],
    },
    {
      section: 'nav.section.materials',
      items: [
        { label: 'nav.community.warehouse', to: '/community/warehouse', icon: 'boxes' },
        { label: 'nav.community.distributions', to: '/community/warehouse/distributions', icon: 'boxes' },
        { label: 'nav.community.returns', to: '/community/warehouse/returns', icon: 'boxes' },
        { label: 'nav.community.stocktake', to: '/community/stocktake', icon: 'checklist' },
        { label: 'nav.community.purchases', to: '/community/purchases', icon: 'cart', badge: 'purchases' },
        { label: 'nav.community.donations', to: '/community/donations', icon: 'gift' },
        // 26/11/2026: trang đối chiếu tiền (mua vật tư / quyên góp / vật tư tự mua).
        { label: 'nav.community.finance', to: '/community/finance', icon: 'reports' },
        // 03/12/2026: catalog model 3D chuyển cho ban hành giáo (BE PARISH).
        { label: 'nav.community.templates', to: '/community/templates', icon: 'boxes' },
      ],
    },
    {
      section: 'nav.section.wrapup',
      items: [
        { label: 'nav.community.checklist', to: '/community/checklist', icon: 'checklist' },
        { label: 'nav.community.reports', to: '/community/reports', icon: 'reports' },
        {
          label: 'nav.community.notifications',
          to: '/community/notifications',
          icon: 'bell',
          badge: 'notifications',
        },
      ],
    },
  ],
  LEADER: [
    {
      // Pen "Khu — *" đặt cả nhóm dưới tiêu đề "Khu vực của tôi".
      section: 'nav.section.myArea',
      items: [
        { label: 'nav.leader.dashboard', to: '/leader', icon: 'dashboard' },
                { label: 'nav.leader.tasks', to: '/leader/tasks', icon: 'tasks' },
        { label: 'nav.leader.regs', to: '/leader/regs', icon: 'inbox', badge: 'support' },
        { label: 'nav.leader.support', to: '/leader/support', icon: 'lifebuoy' },
        { label: 'nav.leader.volunteers', to: '/leader/volunteers', icon: 'users' },
        { label: 'nav.leader.timesheets', to: '/leader/timesheets', icon: 'clock' },
        { label: 'nav.leader.checklist', to: '/leader/checklist', icon: 'checklist' },
        { label: 'nav.leader.finance', to: '/leader/finance', icon: 'reports' },
        {
          label: 'nav.leader.notifications',
          to: '/leader/notifications',
          icon: 'bell',
          badge: 'notifications',
        },
      ],
    },
  ],
  MO: [
    {
      section: 'nav.section.overview',
      items: [
        { label: 'nav.material-officer.dashboard', to: '/material-officer', icon: 'dashboard' },
        { label: 'nav.material-officer.material-needs', to: '/material-officer/material-needs', icon: 'cart' },
        { label: 'nav.material-officer.inventory', to: '/material-officer/inventory', icon: 'boxes' },
        { label: 'nav.material-officer.distributions', to: '/material-officer/distributions', icon: 'boxes' },
        { label: 'nav.material-officer.returns', to: '/material-officer/returns', icon: 'boxes' },

        { label: 'nav.material-officer.material-reports', to: '/material-officer/material-reports', icon: 'checklist' },
        { label: 'nav.material-officer.support-materials', to: '/material-officer/support-materials', icon: 'lifebuoy' },
        { label: 'nav.material-officer.support', to: '/material-officer/support', icon: 'lifebuoy' },
        { label: 'nav.material-officer.categories', to: '/material-officer/categories', icon: 'tags' },
        // Danh mục chuẩn (danh sách vật tư) — Pen không vẽ mục này trong menu
        // nhưng màn vẫn tồn tại và cần lối vào.
        { label: 'nav.material-officer.materials', to: '/material-officer/materials', icon: 'materials' },
      ],
    },
    {
      section: 'nav.section.materials',
      items: [
        {
          label: 'nav.material-officer.purchases',
          to: '/material-officer/purchases',
          icon: 'cart',
          badge: 'purchases',
        },
        { label: 'nav.material-officer.donations', to: '/material-officer/donations', icon: 'gift' },
        { label: 'nav.material-officer.borrowed', to: '/material-officer/borrowed', icon: 'borrowed' },
        { label: 'nav.material-officer.allocations', to: '/material-officer/allocations', icon: 'boxes' },
        { label: 'nav.material-officer.finance', to: '/material-officer/finance', icon: 'reports' },
        {
          label: 'nav.material-officer.notifications',
          to: '/material-officer/notifications',
          icon: 'bell',
          badge: 'notifications',
        },
      ],
    },
  ],
  ADMIN: [
    {
      section: 'nav.section.overview',
      items: [
        { label: 'nav.parish.dashboard', to: '/parish', icon: 'dashboard' },
        // Hub duy nhất cho giáo xứ: tab Giáo xứ / Cộng đoàn / Mùa Giáng sinh /
        // Khu vực công tác + trang con Bản đồ (`/parish/communities/map`).
        // Bỏ mục menu riêng của "khu vực công tác", "bản đồ giáo xứ" (11/11/2026)
        // và "mùa Giáng sinh" (12/11/2026 — ADMIN chỉ xem, mùa nằm trong hub).
        { label: 'nav.parish.communities', to: '/parish/communities', icon: 'church' },
        { label: 'nav.parish.accounts', to: '/parish/accounts', icon: 'accounts' },
      ],
    },
    {
      section: 'nav.section.settings',
      items: [
        { label: 'nav.parish.categories', to: '/parish/categories', icon: 'tags' },
        // 03/12/2026 (3D giai đoạn C): catalog mẫu model .glb dùng cho trình dựng — ADMIN quản lý.
        { label: 'nav.parish.templates', to: '/parish/templates', icon: 'boxes' },
        { label: 'nav.parish.point-rules', to: '/parish/point-rules', icon: 'star' },
        { label: 'nav.parish.notifications', to: '/parish/notifications', icon: 'bell' },
        { label: 'nav.parish.activity', to: '/parish/activity', icon: 'history' },
        { label: 'nav.parish.backup', to: '/parish/backup', icon: 'backup' },
      ],
    },
  ],
}

/**
 * 03/12/2026: trang chi tiết / trình dựng không có mục menu riêng. Trước đây sidebar dựa vào
 * prefix-match của `NavLink` nên hoặc sáng 2 mục (vd "Kho tổng" + "Phát hành"), hoặc không mục nào.
 * Khai báo ở đây để `resolveActiveNavTo` luôn chọn ĐÚNG MỘT mục cho mọi URL.
 */
export const NAV_ALIASES: Partial<Record<Role, NavAlias[]>> = {
  // COMMUNITY: `/areas` là URL cũ của cùng màn danh sách khu vực (index route).
  COMMUNITY: [{ pattern: '/community-coordinator/areas', to: '/community-coordinator' }],
  // LEADER chưa có mục "Khu vực" — trình dựng 2D/3D mở từ danh sách nhiệm vụ.
  LEADER: [
    { pattern: '/leader/areas/:id/builder', to: '/leader/tasks' },
    { pattern: '/leader/areas/:id/designer', to: '/leader/tasks' },
    { pattern: '/leader/areas/:id/design', to: '/leader/tasks' },
  ],
  // ADMIN không còn mục "Khu vực" riêng: khu vực nằm trong hub Giáo xứ & cộng đoàn.
  ADMIN: [
    { pattern: '/parish/areas/:id/tasks', to: '/parish/communities' },
    { pattern: '/parish/areas/:id/designer', to: '/parish/communities' },
    { pattern: '/parish/areas/:id/design', to: '/parish/communities' },
    { pattern: '/parish/areas/:id/builder', to: '/parish/communities' },
  ],
}
