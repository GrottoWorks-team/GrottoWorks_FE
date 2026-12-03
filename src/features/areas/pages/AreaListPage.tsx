// Trang khu vực công tác (COMMITTEE): filter mùa, grid AreaCard + DataTable (toggle),
// tạo/sửa qua AreaFormDialog (prefill mùa), phân công qua AreaAssignDialog.
// 11/11/2026: quyền tạo/điều chỉnh/phân công thuộc **Ban hành giáo (COMMUNITY)**;
// ADMIN (FE `PARISH`) chỉ xem (bảng khu vực nằm trong hub “Giáo xứ & cộng đoàn”).
// BE chưa có DELETE /work-areas → không có nút xoá.
// Click card/row → /community/areas/:id/tasks hoặc /parish/areas/:id/tasks (TaskListPage).
import { useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { LayoutGrid, Table2, Pencil, Plus, UserPlus, FileImage, Map as MapIcon, CircleSlash } from 'lucide-react'
import { PageHeader } from '@/components/shared/PageHeader'
import { DataTable } from '@/components/shared/DataTable'
import { EmptyState } from '@/components/shared/EmptyState'
import { StatusTag } from '@/components/shared/StatusTag'
import { ConfirmDialog } from '@/components/shared/ConfirmDialog'
import { useToast } from '@/components/ui/toast'
import { Button } from '@/components/ui/button'
import { viDate } from '@/lib/format'
import { cn } from '@/lib/utils'
import { useAuth } from '@/lib/auth'
import { useSeasonContext } from '@/features/season/season-context'
import { useAreas, useConfirmAreaNoWork, useSeasons, useUsers } from '../api'
import { AreaCard } from '../components/AreaCard'
import { AreaDetailDialog } from '../components/AreaDetailDialog'
import { AreaFormDialog, SELECT_CLS } from './AreaFormDialog'
import { AreaAssignDialog } from './AreaAssignDialog'
import ParishMapPage from '@/features/map/pages/ParishMapPage'
import type { WorkArea } from '@/types'

type View = 'grid' | 'table' | 'map'

export default function AreaListPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [searchParams, setSearchParams] = useSearchParams()
  const toast = useToast()
  // Ban hành giáo (COMMUNITY) chỉ quản lý/phân bổ khu vực — không mở bản thiết kế.
  // PARISH (quản trị) vẫn xem/duyệt bản thiết kế.
  const { user } = useAuth()
  const canViewDesign = user?.role !== 'COMMUNITY'
  // Từ 11/11/2026: Ban hành giáo (role FE `COMMUNITY`, BE `PARISH`) là người tạo/sửa/
  // phân công khu vực (trưởng khu + trưởng nhóm vật tư); ADMIN (FE `PARISH`) chỉ xem.
  const canEdit = user?.role === 'COMMUNITY'

  // Mùa lấy từ header (SeasonProvider). URL vẫn là nguồn sự thật: dropdown của
  // trang và khung chọn mùa trên header cùng ghi `?season=`.
  const { seasonId: headerSeasonId } = useSeasonContext()
  const [selectedSeason, setSelectedSeason] = useState<string>(
    searchParams.get('season') ?? headerSeasonId ?? 'all',
  )
  // Mùa header của lần render trước — chỉ reset dropdown khi người dùng THẬT SỰ
  // đổi mùa ở header, không reset theo URL (xem effect bên dưới).
  const headerSeasonRef = useRef(headerSeasonId)

  const { data: seasons = [], isPending: isSeasonsPending } = useSeasons()

  // 03/12/2026: sau khi seed lại dữ liệu, `?season=<id>` cũ (mùa đã bị xoá) sẽ làm
  // `GET /seasons/{id}/work-areas` trả 404 liên tục. Bỏ qua id không còn trong danh sách mùa.
  useEffect(() => {
    if (isSeasonsPending || selectedSeason === 'all') return
    if (seasons.some((s) => s.id === selectedSeason)) return
    setSelectedSeason(headerSeasonId ?? 'all')
  }, [headerSeasonId, isSeasonsPending, seasons, selectedSeason])

  // BE không có /areas phẳng: chọn 1 mùa thì gọi 1 lần, "tất cả" thì gọi mỗi
  // mùa một lần rồi gộp.
  const seasonIds = useMemo(
    () =>
      selectedSeason === 'all'
        ? seasons.map((s) => s.id)
        : [selectedSeason].filter((id) => seasons.some((s) => s.id === id) || isSeasonsPending),
    [isSeasonsPending, selectedSeason, seasons],
  )
  const { data: rawAreas = [], isPending: isAreasPending } = useAreas(seasonIds)
  const { data: users = [] } = useUsers()
  const confirmNoWork = useConfirmAreaNoWork()
  const [noWorkArea, setNoWorkArea] = useState<WorkArea | null>(null)

  const onConfirmNoWork = async (area: WorkArea) => {
    try {
      await confirmNoWork.mutateAsync({ id: area.id, version: area.version })
      toast(t('features.areas.noWorkDone'))
    } catch (error) {
      toast(error instanceof Error ? error.message : t('common.error'), 'alert')
    }
  }

  // Đồng bộ khi URL đổi từ ngoài (link có `?season=`, back/forward). Không xử lý
  // trường hợp URL MẤT param: đó chính là lúc người dùng chọn "Tất cả mùa".
  useEffect(() => {
    const fromUrl = searchParams.get('season')
    if (fromUrl) setSelectedSeason(fromUrl)
  }, [searchParams])

  // Đổi mùa ở header → trang đi theo. Trước đây effect này phụ thuộc `seasonParam`
  // (= headerSeasonId khi URL không có param) nên chọn "Tất cả mùa" bị bật lại
  // về mùa header ngay lập tức — đó là bug "không giữ nguyên lựa chọn".
  useEffect(() => {
    if (headerSeasonRef.current === headerSeasonId) return
    headerSeasonRef.current = headerSeasonId
    setSelectedSeason(headerSeasonId ?? 'all')
  }, [headerSeasonId])

  const handleSeasonChange = (seasonId: string) => {
    setSelectedSeason(seasonId)
    const nextParams = new URLSearchParams(searchParams)
    if (seasonId === 'all') {
      nextParams.delete('season')
    } else {
      nextParams.set('season', seasonId)
    }
    setSearchParams(nextParams, { replace: true })
  }

  const seasonMap = useMemo(() => new Map(seasons.map((s) => [s.id, s])), [seasons])

  const areas = useMemo(() => {
    // Chỉ lọc theo cộng đoàn khi tài khoản THỰC SỰ thuộc một cộng đoàn; tài khoản
    // ban hành giáo cấp giáo xứ (không có communityId) thấy toàn bộ khu.
    if (user?.role === 'COMMUNITY' && user.communityId) {
      return rawAreas.filter((a) => a.communityId === user.communityId)
    }
    return rawAreas
  }, [rawAreas, user])

  const [view, setView] = useState<View>('grid')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<WorkArea | null>(null)
  const [assigning, setAssigning] = useState<WorkArea | null>(null)
  const [detailAreaId, setDetailAreaId] = useState<string | null>(null)

  // Link từ màn Mùa ("thiếu trưởng khu / trưởng nhóm vật tư") → mở đúng khu để sửa.
  const editAreaId = searchParams.get('area')
  useEffect(() => {
    if (!editAreaId || !canEdit) return
    const hit = rawAreas.find((a) => a.id === editAreaId)
    if (!hit) return
    setEditing(hit)
    // 03/12/2026: phải mở dialog, nếu chỉ `setEditing` thì link "sửa khu này" mở ra không thấy gì.
    setFormOpen(true)
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        next.delete('area')
        return next
      },
      { replace: true },
    )
  }, [editAreaId, rawAreas, canEdit, setSearchParams])

  const nameOf = (id: string) => users.find((u) => u.id === id)?.name ?? '—'
  const displayName = (a: WorkArea) =>
    a.name?.trim() || t('features.areas.fallbackName', { id: a.id.slice(0, 8) })

  const columns = useMemo(
    () => [
      {
        key: 'name',
        header: t('features.areas.name'),
        render: (a: WorkArea) => (
          <div>
            <span className="font-semibold text-foreground">{displayName(a)}</span>
            {a.description ? (
              <p className="line-clamp-1 text-xs text-muted-foreground" title={a.description}>
                {a.description}
              </p>
            ) : null}
          </div>
        ),
      },
      {
        key: 'season',
        header: t('features.areas.season'),
        render: (a: WorkArea) => {
          const season = seasonMap.get(a.seasonId ?? '')
          return (
            <span className="inline-flex items-center rounded-full border border-border bg-background px-2 py-0.5 text-xs font-semibold text-muted-foreground">
              {season ? t('features.areas.seasonBadge', { year: season.year }) : '—'}
            </span>
          )
        },
      },
      {
        key: 'leaderId',
        header: t('features.areas.leader'),
        render: (a: WorkArea) => nameOf(a.leaderId),
      },
      {
        key: 'officerId',
        header: t('features.areas.officer'),
        render: (a: WorkArea) => nameOf(a.officerId),
      },
      {
        key: 'deadline',
        header: t('features.areas.deadline'),
        render: (a: WorkArea) => (
          <span className="tabular text-xs font-medium text-muted-foreground">
            {a.deadline ? viDate(a.deadline) : '—'}
          </span>
        ),
      },
      {
        key: 'status',
        header: t('common.status'),
        render: (a: WorkArea) => <StatusTag status={a.status} />,
      },
      {
        key: 'actions',
        header: t('common.actions'),
        render: (a: WorkArea) => (
          <div className="flex justify-end gap-1">
            {canViewDesign && (
              <Button
                variant="ghost"
                size="icon"
                aria-label={t('features.design.openDesign')}
                onClick={(e) => {
                  // Nút nằm trong <tr onClick> của DataTable — chặn bubble để không nhảy sang trang nhiệm vụ.
                  e.stopPropagation()
                  navigate(
                    `${pathname.startsWith('/parish') ? '/parish' : '/community'}/areas/${a.id}/designer`,
                  )
                }}
              >
                <FileImage className="size-4" />
              </Button>
            )}
            {/* Tạo/sửa/phân công chỉ dành cho admin (PARISH). */}
            {canEdit && (
              <>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={t('features.areas.assign')}
                  onClick={(e) => {
                    e.stopPropagation()
                    setAssigning(a)
                  }}
                >
                  <UserPlus className="size-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={t('common.edit')}
                  onClick={(e) => {
                    // 03/12/2026: thiếu stopPropagation → click "xuyên" xuống dòng bảng (mở trang nhiệm vụ)
                    // nên dialog sửa khu vực (kèm ước lượng vật tư) không bao giờ hiện ra.
                    e.stopPropagation()
                    setEditing(a)
                    setFormOpen(true)
                  }}
                >
                  <Pencil className="size-4" />
                </Button>
                {(a.status === 'PLANNED' || a.status === 'IN_PROGRESS') && (
                  // P1-3: khu không phát sinh việc nào vẫn phải đi tiếp sang kiểm tra sẵn sàng.
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={t('features.areas.noWork')}
                    title={t('features.areas.noWork')}
                    onClick={(e) => {
                      e.stopPropagation()
                      setNoWorkArea(a)
                    }}
                  >
                    <CircleSlash className="size-4" />
                  </Button>
                )}
              </>
            )}
          </div>
        ),
      },
    ],
    [t, users, seasonMap, navigate, pathname, canViewDesign, canEdit],
  )
  const isPending = isAreasPending || isSeasonsPending

  return (
    <div>
      <PageHeader
        title={t('features.areas.title')}
        sub={t('features.areas.sub')}
        actions={
          <>
            <div
              role="group"
              aria-label={t('features.areas.view')}
              className="flex overflow-hidden rounded-md border border-border"
            >
              {(
                [
                  ['grid', LayoutGrid, t('features.areas.viewGrid')],
                  ['table', Table2, t('features.areas.viewTable')],
                  ['map', MapIcon, t('features.map.title')],
                ] as const
              ).map(([v, Icon, label]) => (
                <button
                  key={v}
                  type="button"
                  aria-label={label}
                  aria-pressed={view === v}
                  onClick={() => setView(v)}
                  className={cn(
                    'grid size-10 place-items-center transition-colors',
                    view === v
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-card text-muted-foreground hover:text-primary',
                  )}
                >
                  <Icon className="size-4" />
                </button>
              ))}
            </div>
            {canEdit && (
              <Button
                onClick={() => {
                  setEditing(null)
                  setFormOpen(true)
                }}
              >
                <Plus className="size-4" />
                {t('features.areas.create')}
              </Button>
            )}
          </>
        }
      />

      {!canEdit && (
        <p className="mb-4 rounded-md border border-border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
          {t('features.areas.parishOnlyHint')}
        </p>
      )}

      {/* Filter bar */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card/60 px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="area-season-filter" className="lbl-mono cursor-pointer">
            {t('features.areas.seasonFilter')}:
          </label>
          <select
            id="area-season-filter"
            aria-label={t('features.areas.seasonFilter')}
            value={selectedSeason}
            onChange={(e) => handleSeasonChange(e.target.value)}
            className={cn(SELECT_CLS, 'h-9 w-auto min-w-[200px] text-xs font-medium')}
          >
            <option value="all">{t('features.areas.allSeasons')}</option>
            {seasons.map((s) => (
              <option key={s.id} value={s.id}>
                {t('features.season.optionLabel', { year: s.year, status: t(`status.${s.status}`, s.status) })}
              </option>
            ))}
          </select>
        </div>
        <span className="tabular text-xs font-semibold text-muted-foreground">
          {t('common.total', { n: areas.length })}
        </span>
      </div>

      {isPending ? (
        <p className="lbl-mono">{t('common.loading')}</p>
      ) : view === 'grid' ? (
        areas.length ? (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-5">
            {areas.map((a, i) => (
              <AreaCard
                key={a.id}
                area={a}
                index={i}
                seasonYear={seasonMap.get(a.seasonId ?? 's1')?.year}
                onClick={(x) =>
                  navigate(
                    `${pathname.startsWith('/parish') ? '/parish' : '/community'}/areas/${x.id}/tasks`,
                  )
                }
                onOpenDetail={(x) => setDetailAreaId(x.id)}
                onOpenDesign={
                  canViewDesign
                    ? (x) =>
                        navigate(
                          `${pathname.startsWith('/parish') ? '/parish' : '/community'}/areas/${x.id}/designer`,
                        )
                    : undefined
                }
              />
            ))}
          </div>
        ) : (
          <EmptyState text={t('features.areas.empty')} />
        )
      ) : view === 'map' ? (
        <ParishMapPage embedded />
      ) : (
        <DataTable
          rows={areas}
          columns={columns}
          searchKeys={['name']}
          pageSize={8}
          emptyText={t('features.areas.empty')}
          onRowClick={(a) =>
            navigate(
              `${pathname.startsWith('/parish') ? '/parish' : '/community'}/areas/${a.id}/tasks`,
            )
          }
        />
      )}

      {formOpen && (
        <AreaFormDialog
          area={editing}
          defaultSeasonId={selectedSeason !== 'all' ? selectedSeason : undefined}
          onClose={() => setFormOpen(false)}
        />
      )}
      {assigning && <AreaAssignDialog area={assigning} onClose={() => setAssigning(null)} />}
      <ConfirmDialog
        open={Boolean(noWorkArea)}
        title={t('features.areas.noWorkTitle')}
        description={t('features.areas.noWorkHint', {
          name: noWorkArea ? displayName(noWorkArea) : '',
        })}
        confirmLabel={t('features.areas.noWork')}
        onConfirm={() => {
          if (noWorkArea) void onConfirmNoWork(noWorkArea)
        }}
        onClose={() => setNoWorkArea(null)}
      />
      <AreaDetailDialog
        areaId={detailAreaId}
        open={Boolean(detailAreaId)}
        onClose={() => setDetailAreaId(null)}
      />
    </div>
  )
}
