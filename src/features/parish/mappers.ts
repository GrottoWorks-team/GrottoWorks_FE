// Dịch DTO của ParishCoordination service sang domain type của FE.
// Một chỗ duy nhất — page/hook không tự map tay.
import type { Community, Parish, Role, Season, User, WorkArea } from '@/types'
import type { CommunityDto, ParishDto, SeasonDto, WorkAreaDto } from '@/types/parish'
import type { AdminUserDto } from '@/types/identity'

/** BE trả null cho field optional, domain type dùng undefined. */
const opt = (v: string | null | undefined): string | undefined =>
  v === null || v === undefined || v === '' ? undefined : v

export function toParish(dto: ParishDto): Parish {
  return {
    id: dto.id,
    name: dto.name,
    address: opt(dto.address),
    description: opt(dto.description),
    status: dto.status,
    version: dto.version,
  }
}

export function toCommunity(dto: CommunityDto): Community {
  return {
    id: dto.id,
    parishId: dto.parishId,
    name: dto.name,
    description: opt(dto.description),
    status: dto.status,
    version: dto.version,
  }
}

export function toSeason(dto: SeasonDto): Season {
  return {
    id: dto.id,
    parishId: dto.parishId,
    name: dto.name,
    year: dto.seasonYear,
    startDate: dto.startDate,
    endDate: dto.endDate,
    status: dto.status,
    phase: dto.phase ?? 'EXECUTION',
    budget: dto.estimatedBudget ?? 0,
    description: opt(dto.description),
    // BE không có cộng đoàn trên mùa (quan hệ nằm ở WorkArea.CommunityId) → không
    // tạo field `communityIds` giả ở đây (trước đây luôn [] khiến UI chặn sai).
    version: dto.version,
    createdAt: dto.createdAt,
    settledAt: dto.settledAt ?? null,
  }
}

export function toWorkArea(dto: WorkAreaDto): WorkArea {
  return {
    id: dto.id,
    seasonId: dto.seasonId,
    // BE WorkAreaDto (27ed9c8) bat buoc tra Name — khong con can fallback bia ten.
    name: dto.name,
    description: opt(dto.description),
    categoryId: opt(dto.categoryId),
    communityId: opt(dto.communityId),
    leaderId: dto.leaderId ?? '',
    officerId: dto.materialOfficerId ?? '',
    startDate: opt(dto.startDate),
    deadline: opt(dto.deadline),
    status: dto.status,
    version: dto.version,
    // 26/11/2026: ghim khu trên sơ đồ giờ do BE lưu (`mapX/mapY`, chuẩn hoá 0..1).
    ...(typeof dto.mapX === 'number' && typeof dto.mapY === 'number'
      ? { mapX: dto.mapX, mapY: dto.mapY }
      : {}),
    // KHÔNG map type/level/progress/volunteerCount/taskCount: `WorkAreaDto` của BE
    // không có (trước đây hardcode 'GROTTO'/0 khiến UI hiện dữ liệu giả).
  }
}

export function toUser(dto: AdminUserDto): User {
  let hue = 0
  for (let i = 0; i < dto.email.length; i++) hue = (hue * 31 + dto.email.charCodeAt(i)) | 0
  const avatarHue = Math.abs(hue) % 360

  return {
    id: dto.id,
    name: dto.displayName || dto.email,
    email: dto.email,
    role: (dto.role as Role) || 'VOLUNTEER',
    communityId: opt(dto.communityId),
    parishId: opt(dto.parishId),
    locked: dto.status === 'LOCKED',
    skills: [],
    points: 0,
    avatarHue,
  }
}
