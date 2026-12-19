// Users domain — query key ['users']. Feature khác cần chọn user theo role
// thì import hook từ đây, KHÔNG copy trùng key.
//
// BE (Identity):
//   GET /api/v1/users        → PARISH | LEADER | MO, user cùng giáo xứ, có phân trang
//   GET /api/v1/admin/users  → ADMIN (ADMIN không thuộc policy của endpoint trên → 403)
// Trước đây gọi `/api/users` của lớp MSW đã bị xoá nên luôn 404.
import { useQuery } from '@tanstack/react-query'
import { api, apiPaged } from '@/lib/api'
import { normalizeRole, useAuth } from '@/lib/auth'
import type { User } from '@/types'

interface UserSummaryDto {
  id: string
  displayName: string
  email: string
  phone?: string | null
  role: string
  status: string
  communityId?: string | null
  parishId?: string | null
  version?: number
  skillIds?: string[]
}

interface SkillDto {
  id: string
  name: string
}

/** Scoped managers use personnel; administrators and assigned staff retain their own APIs. */
async function fetchUserDtos(role?: User['role'], withSkills = false): Promise<(UserSummaryDto & { skillIds?: string[] })[]> {
  const endpoint = role === 'ADMIN' ? 'admin/users' : role === 'COMMUNITY' || (role === 'PARISH' && !withSkills) ? 'personnel' : 'users'
  const users: UserSummaryDto[] = []
  for (let page = 1; ; page++) {
    const result = await apiPaged<UserSummaryDto>(`/api/v1/${endpoint}?size=100&page=${page}`)
    users.push(...result.data)
    if (!result.page || page >= result.page.totalPages) break
  }
  return users
}

/** Hue avatar ổn định theo id để UI không đổi màu mỗi lần load. */
function hueFrom(seed: string): number {
  let hue = 0
  for (let i = 0; i < seed.length; i += 1) hue = (hue * 31 + seed.charCodeAt(i)) % 360
  return hue
}

// Lưu ý: query bị `enabled: false` thì `isPending` vẫn là true → đừng gate UI
// đang tải theo kiểu này khi tắt query.
export function useUsers(options: { enabled?: boolean; withSkills?: boolean } = {}) {
  const withSkills = options.withSkills ?? true
  const { user } = useAuth()
  return useQuery({
    // 2 biến thể cache riêng để không đá nhau giữa "đủ field" và "chỉ tên".
    queryKey: ['users', withSkills ? 'skills' : 'names', user?.id, user?.role, user?.parishId, user?.communityId],
    enabled: (options.enabled ?? true) && Boolean(user && ['ADMIN', 'PARISH', 'COMMUNITY', 'LEADER', 'MO'].includes(user.role)),
    queryFn: async (): Promise<User[]> => {
      // BE trả skillId (GUID) — dịch sang tên để các trang hiển thị như trước.
      const [dtos, skills] = await Promise.all([
        fetchUserDtos(user?.role, withSkills),
        withSkills
          ? api<SkillDto[]>('/api/v1/skills').catch(() => [] as SkillDto[])
          : Promise.resolve([] as SkillDto[]),
      ])
      const nameById = new Map(skills.map((skill) => [skill.id, skill.name]))
      return dtos.filter(dto => normalizeRole(dto.role)).map((dto) => ({
        id: dto.id,
        name: dto.displayName || dto.email,
        email: dto.email,
        role: normalizeRole(dto.role)!,
        rawRole: dto.role,
        communityId: dto.communityId ?? undefined,
        parishId: dto.parishId ?? user?.parishId,
        status: dto.status.toUpperCase(),
        version: dto.version,
        phone: dto.phone ?? undefined,
        locked: dto.status?.toUpperCase() === 'LOCKED',
        skills: (dto.skillIds ?? [])
          .map((id) => nameById.get(id))
          .filter((name): name is string => Boolean(name)),
        // ponytail: điểm thưởng chưa có ở BE (service Volunteer/Reward chưa gắn).
        points: 0,
        avatarHue: hueFrom(dto.id || dto.email),
      }))
    },
  })
}
