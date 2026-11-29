// Lối thoát cho trang lỗi (404/403): lấy từ NAV thật của vai đang đăng nhập.
// Trước đây hai trang tự ghép đường dẫn (`/leader/inventory`, `/community/warehouse`)
// — vai không có khu vực đó thì bấm vào lại ra 404 chồng lên chính trang lỗi.
import { ICONS } from '@/components/shared/AppShell'
import { NAV } from '@/components/shared/nav-config'
import type { Role } from '@/types'

export interface ErrorLink {
  key: string
  to: string
  labelKey: string
  icon: (typeof ICONS)[string]
}

/** Tối đa `max` khu vực đầu tiên trong menu của vai — và bỏ khu vực vừa bị chặn. */
export function errorLinks(role: Role | undefined, blockedPath: string, max = 4): ErrorLink[] {
  if (!role) return []
  const blocked = blockedPath.split('/').filter(Boolean)[0] ?? ''
  const seen = new Set<string>()
  const links: ErrorLink[] = []
  for (const group of NAV[role]) {
    for (const item of group.items) {
      if (seen.has(item.to)) continue
      if (item.to.split('/').filter(Boolean)[0] === blocked) continue
      seen.add(item.to)
      links.push({ key: item.to, to: item.to, labelKey: item.label, icon: ICONS[item.icon ?? 'dashboard'] })
      if (links.length >= max) return links
    }
  }
  return links
}
