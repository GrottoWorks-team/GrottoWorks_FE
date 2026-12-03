// 03/12/2026: chọn mục menu DUY NHẤT được làm sáng cho mọi URL của sidebar.
// Lý do tách khỏi AppShell: `NavLink` chỉ so prefix nên mục cha (`/community/warehouse`) sáng
// cùng mục con (`/community/warehouse/distributions`); hàm này khớp path dài nhất nên chỉ trả 1 mục.
import type { NavAlias, NavItem } from './nav-config'

/** `/a/b` khớp `/a/b` và `/a/b/...`, nhưng KHÔNG khớp `/a/bc`. */
export function isSegmentPrefix(pathname: string, to: string): boolean {
  return pathname === to || (pathname.startsWith(to) && pathname.charAt(to.length) === '/')
}

/** So khớp pattern có `:param` (mỗi `:param` đúng một đoạn, không rỗng). */
export function matchesNavPattern(pathname: string, pattern: string): boolean {
  const parts = pattern.split('/')
  const segments = pathname.split('/')
  if (parts.length !== segments.length) return false
  return parts.every((part, index) =>
    part.startsWith(':') ? segments[index].length > 0 : part === segments[index],
  )
}

const longest = (values: string[]): string | undefined =>
  values.sort((a, b) => b.length - a.length)[0]

export interface ActiveNavOptions {
  /** Dashboard của role — CHỈ khớp chính xác, không khớp mọi trang con. */
  homePath?: string
  /** Trang không có mục menu riêng (chi tiết / trình dựng) → mục cần làm sáng. */
  aliases?: readonly NavAlias[]
}

/**
 * Mục menu cần làm sáng (đúng MỘT): mục khớp path cụ thể nhất, hoặc alias của trang không có mục
 * menu riêng. Trả `null` khi URL không thuộc menu nào (vd `/leader/purchases` — route mồ côi).
 */
export function resolveActiveNavTo(
  items: readonly Pick<NavItem, 'to'>[],
  pathname: string,
  { homePath, aliases = [] }: ActiveNavOptions = {},
): string | null {
  // Dashboard không được sáng ở mọi trang con: chỉ khớp chính xác.
  if (homePath && pathname === homePath) return homePath

  const direct = longest(
    items
      .map((item) => item.to)
      .filter((to) => to !== homePath && isSegmentPrefix(pathname, to)),
  )
  const aliased = longest(
    aliases.filter((alias) => matchesNavPattern(pathname, alias.pattern)).map((alias) => alias.to),
  )

  if (!direct) return aliased ?? null
  if (!aliased) return direct
  // Alias chỉ thắng khi trỏ tới mục cụ thể hơn (vd `/parish` → `/parish/communities`).
  return aliased.length > direct.length ? aliased : direct
}
