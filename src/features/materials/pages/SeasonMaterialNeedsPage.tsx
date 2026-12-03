// Màn hình Tổng hợp nhu cầu mua vật tư mùa vụ (/material-officer/material-needs)
// E5: GET /api/v1/seasons/{seasonId}/material-needs (PARISH, LEADER, MO)
// Bố cục/màu/cỡ chữ theo bản thiết kế Pen "Vật tư — Tổng Hợp Nhu Cầu".
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AlertCircle, ChevronLeft, ChevronRight, FileDown, ShoppingBag } from 'lucide-react'
import { PageHeader } from '@/components/shared/PageHeader'
import { Button } from '@/components/ui/button'
import { exportCsv } from '@/lib/csv'
import { cn } from '@/lib/utils'
import { useSeasonMaterialNeeds, useMaterialCatalog } from '../api'
import { useSeasons } from '@/features/season/api'
import { useSeasonContext } from '@/features/season/season-context'
import { useAreas } from '@/features/areas/api'
import i18n from '@/lib/i18n'

const SELECT_CLS =
  'h-8 rounded-[9px] border border-[#DBE5D6] bg-[#F7F9F5] px-2.5 text-[10.5px] text-[#2C463A] focus-visible:outline-none focus-visible:border-[#0A5C36]'
const CARD =
  'w-full overflow-hidden rounded-[16px] border border-[#E3EAE0] bg-white shadow-[0px_1px_2px_#06281B0A]'
const RULE = 'h-px w-full bg-[#ECF1E9]'
const TH = 'font-mono text-[9px] font-semibold uppercase tracking-[1px] text-[#8C9F94]'

export default function SeasonMaterialNeedsPage() {
  const { t } = useTranslation()

  const [page, setPage] = useState(1)
  const pageSize = 15

  const [selectedSeason, setSelectedSeason] = useState('')
  const [selectedWorkArea, setSelectedWorkArea] = useState('')
  const [selectedMaterial, setSelectedMaterial] = useState('')

  // Master data for filters
  const { data: seasons = [] } = useSeasons()
  const { seasonId: headerSeasonId } = useSeasonContext()
  const activeSeason = seasons.find((s) => s.status === 'ACTIVE') || seasons[0]
  // Ưu tiên: mùa chọn trong trang → mùa đang chọn ở header → ACTIVE (chốt chặn
  // khi header chưa resolve xong, hoặc trang mount trong unit test không có provider).
  const currentSeasonId = selectedSeason || headerSeasonId || activeSeason?.id || ''

  // Đổi mùa ở header → trang đi theo (bỏ khu vực đã chọn vì khu thuộc mùa cũ).
  const headerSeasonRef = useRef(headerSeasonId)
  useEffect(() => {
    if (headerSeasonRef.current === headerSeasonId) return
    headerSeasonRef.current = headerSeasonId
    setSelectedSeason('')
    setSelectedWorkArea('')
    setPage(1)
  }, [headerSeasonId])

  const { data: areas = [] } = useAreas(currentSeasonId ? [currentSeasonId] : undefined)
  const { data: catalogResult } = useMaterialCatalog({ page: 1, size: 100 })
  const catalogMaterials = catalogResult?.data || []

  // Material needs query (E5)
  const { data: needsResult, isPending, isError, refetch } = useSeasonMaterialNeeds(currentSeasonId, {
    page,
    size: pageSize,
    workAreaId: selectedWorkArea || undefined,
    materialId: selectedMaterial || undefined,
  })

  const rows = needsResult?.data || []
  const pageInfo = needsResult?.page || { page: 1, size: pageSize, totalItems: 0, totalPages: 1 }

  const totalAreasInNeeds = useMemo(() => new Set(rows.map((r) => r.workAreaId)).size, [rows])

  const onExport = () => {
    exportCsv(
      'grottoworks-tong-hop-nhu-cau.csv',
      rows.map((row) => ({
        [t('features.needs.colWorkArea', { defaultValue: 'Khu vực công tác' })]: row.workAreaName,
        [t('features.needs.colMaterial', { defaultValue: 'Vật tư danh mục' })]: row.materialName,
        [t('features.needs.colUnit', { defaultValue: 'ĐVT' })]: row.unit,
        [t('features.needs.colRequired', { defaultValue: 'Tổng nhu cầu' })]: row.required,
        [t('features.needs.colShortage', { defaultValue: 'Số lượng cần mua thêm' })]: row.shortage,
      })),
    )
  }

  return (
    <div>
      <PageHeader
        title={t('features.needs.title', { defaultValue: 'Tổng hợp nhu cầu mua vật tư mùa vụ' })}
        sub={t('features.needs.sub', { defaultValue: i18n.t('features.materials.needsSub') })}
        actions={
          <>
            <select
              value={selectedSeason || currentSeasonId}
              onChange={(e) => {
                setSelectedSeason(e.target.value)
                setSelectedWorkArea('')
                setPage(1)
              }}
              className={SELECT_CLS}
              aria-label={t('features.needs.filterSeason', { defaultValue: 'Lọc theo mùa vụ' })}
            >
              {seasons.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <select
              value={selectedWorkArea}
              onChange={(e) => {
                setSelectedWorkArea(e.target.value)
                setPage(1)
              }}
              className={SELECT_CLS}
              aria-label={t('features.needs.filterWorkArea', { defaultValue: 'Lọc theo khu vực' })}
            >
              <option value="">{t('features.needs.allWorkAreas', { defaultValue: 'Tất cả khu vực' })}</option>
              {areas.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
            <select
              value={selectedMaterial}
              onChange={(e) => {
                setSelectedMaterial(e.target.value)
                setPage(1)
              }}
              className={SELECT_CLS}
              aria-label={t('features.needs.filterMaterial', { defaultValue: 'Lọc theo vật tư' })}
            >
              <option value="">{t('features.needs.allMaterials', { defaultValue: 'Tất cả vật tư' })}</option>
              {catalogMaterials.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.code} - {m.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={onExport}
              disabled={rows.length === 0}
              className="flex h-[38px] items-center gap-[7px] rounded-[11px] border border-[#DBE5D6] bg-white px-3 transition-colors hover:bg-[#F4F8F1] disabled:opacity-55"
            >
              <FileDown className="size-[13px] text-[#3F7F5B]" aria-hidden />
              <span className="text-[12px] font-semibold text-[#2C463A]">
                {t('features.materials.exportCsv', { defaultValue: 'Xuất CSV' })}
              </span>
            </button>
          </>
        }
      />

      <section id="mo-needs-card" className={CARD}>
        <div className="flex w-full items-center justify-between gap-3 px-4 py-[14px]">
          <span className="text-[9.5px] font-semibold uppercase tracking-[1.1px] text-[#8C9F94]">
            {t('features.needs.cardHead', { defaultValue: 'Mặt hàng cần mua' })}
          </span>
          <span className="flex w-fit items-center rounded-full bg-[#F1F6EE] px-[9px] py-1 text-[10px] font-bold text-[#4F7A61]">
            {t('features.needs.itemsCount', { defaultValue: '{{count}} mặt hàng', count: pageInfo.totalItems })}
          </span>
        </div>
        <div className={RULE} />
        <div className="flex w-full items-center gap-3 bg-[#F7F9F5] px-4 py-[10px]">
          <span className={cn(TH, 'min-w-0 flex-1')}>
            {t('features.needs.colWorkArea', { defaultValue: 'Khu vực công tác' })}
          </span>
          <span className={cn(TH, 'min-w-0 flex-1')}>
            {t('features.needs.colMaterial', { defaultValue: 'Vật tư danh mục' })}
          </span>
          <span className={cn(TH, 'w-[70px] shrink-0')}>{t('features.needs.colUnit', { defaultValue: 'ĐVT' })}</span>
          <span className={cn(TH, 'w-[110px] shrink-0 text-right')}>
            {t('features.needs.colRequired', { defaultValue: 'Tổng nhu cầu' })}
          </span>
          <span className={cn(TH, 'w-[140px] shrink-0 text-right')}>
            {t('features.needs.colShortage', { defaultValue: 'Cần mua thêm' })}
          </span>
        </div>

        {isPending ? (
          <p className="py-10 text-center font-mono text-xs text-[#8AA298]">{t('common.loading')}</p>
        ) : isError ? (
          <div className="flex flex-col items-center gap-3 py-12 text-center">
            <AlertCircle className="size-8 text-[#B4483F]/80" aria-hidden />
            <p className="text-[11.5px] text-[#B4483F]">
              {t('features.needs.loadError', { defaultValue: i18n.t('features.materials.needsLoadError') })}
            </p>
            <Button variant="outline" size="sm" onClick={() => refetch()}>
              {t('common.retry', { defaultValue: 'Thử lại' })}
            </Button>
          </div>
        ) : rows.length === 0 ? (
          <div className="flex flex-col items-center gap-[9px] px-4 py-12 text-center">
            <ShoppingBag className="size-6 text-[#C2D0C4]" aria-hidden />
            <span className="text-[12px] font-semibold text-[#7C9287]">
              {t('features.needs.empty', { defaultValue: i18n.t('features.materials.needsEmpty') })}
            </span>
          </div>
        ) : (
          <ul className="flex w-full flex-col">
            {rows.map((row, idx) => (
              <li
                key={`${row.workAreaId}-${row.materialId}-${idx}`}
                className="flex w-full items-center gap-3 border-b border-[#F0F4EC] px-4 py-[11px] last:border-0"
              >
                <span className="min-w-0 flex-1 truncate text-[11.5px] font-semibold text-[#0B2E1F]">
                  {row.workAreaName}
                </span>
                <span className="flex min-w-0 flex-1 items-center gap-[8px]">
                  <span className="w-fit shrink-0 rounded-[5px] bg-[#F3F6F1] px-[6px] py-[2px] font-mono text-[8.5px] font-bold tracking-[0.5px] text-[#52705F]">
                    {row.materialCode}
                  </span>
                  <span className="min-w-0 truncate text-[11.5px] text-[#233A2E]">{row.materialName}</span>
                </span>
                <span className="w-[70px] shrink-0 font-mono text-[10px] text-[#7C9287]">{row.unit}</span>
                <span className="w-[110px] shrink-0 text-right font-mono text-[11px] text-[#233A2E]">
                  {row.required.toLocaleString()}
                </span>
                <span className="w-[140px] shrink-0 text-right">
                  <span className="inline-flex items-center rounded-full border border-[#EFCFC7] bg-[#FBEDEA] px-2 py-[3px] font-mono text-[9.5px] font-bold text-[#A33F37]">
                    +{row.shortage.toLocaleString()} {row.unit}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        )}

        <div className="flex w-full flex-wrap items-center justify-between gap-3 border-t border-[#ECF1E9] px-4 py-[11px]">
          <span className="text-[10.5px] text-[#96AAA0]">
            {t('features.needs.footSummary', {
              defaultValue: '{{count}} mặt hàng · {{areas}} khu vực cần mua',
              count: pageInfo.totalItems,
              areas: totalAreasInNeeds,
            })}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={pageInfo.page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="grid size-6 place-items-center rounded-[7px] border border-[#DBE5D6] bg-white text-[#3F7F5B] transition-colors hover:bg-[#F4F8F1] disabled:opacity-40"
              aria-label={t('common.previous', { defaultValue: 'Trước' })}
            >
              <ChevronLeft className="size-3" aria-hidden />
            </button>
            <span className="font-mono text-[10px] text-[#6B8175]">
              {pageInfo.page}/{Math.max(1, pageInfo.totalPages)}
            </span>
            <button
              type="button"
              disabled={pageInfo.page >= pageInfo.totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="grid size-6 place-items-center rounded-[7px] border border-[#DBE5D6] bg-white text-[#3F7F5B] transition-colors hover:bg-[#F4F8F1] disabled:opacity-40"
              aria-label={t('common.next', { defaultValue: 'Sau' })}
            >
              <ChevronRight className="size-3" aria-hidden />
            </button>
          </div>
        </div>
      </section>
    </div>
  )
}
