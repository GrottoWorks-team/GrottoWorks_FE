// Sổ danh mục vật tư dùng chung (/material-officer/materials)
// C4: GET /api/v1/materials (Catalog, phân trang, lọc nhóm danh mục)
// C5: POST /api/v1/materials
// C6: PATCH /api/v1/materials/{materialId}
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Ban, CheckCircle2, ChevronLeft, ChevronRight, FileDown, Pencil, Plus, Search } from 'lucide-react'
import { PageHeader } from '@/components/shared/PageHeader'
import { EmptyState } from '@/components/shared/EmptyState'
import { DetailDialog } from '@/components/shared/DetailDialog'
import { CLICKABLE_ROW, isInteractiveTarget } from '@/components/shared/rowActivation'
import { Button } from '@/components/ui/button'
import { useToast } from '@/components/ui/toast'
import { exportCsv } from '@/lib/csv'
import {
  useMaterialCatalog,
  useMaterialCategories,
  useUpdateMaterialCatalogItem,
} from '../api'
import type { MaterialCatalogItemDto } from '../api'
import { MaterialCatalogFormDialog } from './MaterialCatalogFormDialog'

export default function MaterialListPage() {
  const { t } = useTranslation()
  const toast = useToast()

  const [page, setPage] = useState(1)
  const pageSize = 10
  const [selectedCategory, setSelectedCategory] = useState('')
  const [searchTerm, setSearchTerm] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')

  const { data: categories = [] } = useMaterialCategories()
  const { data: catalogResult, isPending, isError, error, refetch } = useMaterialCatalog({
    page,
    size: pageSize,
    categoryId: selectedCategory || undefined,
    q: debouncedSearch || undefined,
  })

  const updateItem = useUpdateMaterialCatalogItem()

  const [formOpen, setFormOpen] = useState(false)
  const [editingItem, setEditingItem] = useState<MaterialCatalogItemDto | null>(null)
  const [detailItem, setDetailItem] = useState<MaterialCatalogItemDto | null>(null)

  const materials = catalogResult?.data || []
  const pageInfo = catalogResult?.page || {
    page: 1,
    size: pageSize,
    totalItems: 0,
    totalPages: 1,
  }

  const categoryNameMap = useMemo(() => {
    const map = new Map<string, string>()
    for (const c of categories) {
      map.set(c.id, c.name)
    }
    return map
  }, [categories])

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      setDebouncedSearch(searchTerm.trim())
      setPage(1)
    }
  }

  const onToggleStatus = async (item: MaterialCatalogItemDto) => {
    const nextStatus = item.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE'
    try {
      await updateItem.mutateAsync({
        materialId: item.id,
        status: nextStatus,
      })
      toast(
        nextStatus === 'ACTIVE'
          ? t('features.materials.catalog.statusActivated', { code: item.code })
          : t('features.materials.catalog.statusDeactivated', { code: item.code }),
      )
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : t('features.materials.catalog.statusError')
      toast(message)
    }
  }

  const onExport = () => {
    if (!materials.length) return
    exportCsv(
      'grottoworks-danh-muc-vat-tu.csv',
      materials.map((m) => ({
        [t('features.materials.catalog.code')]: m.code,
        [t('features.materials.catalog.name')]: m.name,
        [t('features.materials.catalog.category')]: categoryNameMap.get(m.categoryId) || '—',
        [t('features.materials.catalog.unitFullName')]: m.unit,
        [t('features.materials.catalog.desc')]: m.description || '',
        [t('common.status')]: m.status === 'ACTIVE' ? t('features.materials.catalog.statusActive') : t('features.materials.catalog.statusInactive'),
      })),
    )
    toast(t('features.materials.catalog.exported'))
  }

  return (
    <div>
      <PageHeader
        title={t('features.materials.catalog.title')}
        sub={t('features.materials.catalog.sub')}
        actions={
          <>
            <button
              type="button"
              onClick={onExport}
              disabled={!materials.length}
              className="flex h-[38px] items-center gap-[7px] rounded-[11px] border border-[#DBE5D6] bg-white px-3 text-[12px] font-semibold text-[#2C463A] transition-colors hover:bg-[#F4F8F1] disabled:opacity-55"
            >
              <FileDown className="size-[13px] text-[#3F7F5B]" aria-hidden />
              {t('features.materials.catalog.exportCsv')}
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingItem(null)
                setFormOpen(true)
              }}
              className="flex h-[38px] items-center gap-[7px] rounded-[11px] bg-[#0A5C36] px-3 text-[12px] font-bold text-white shadow-[0px_6px_14px_#0A5C362E] transition-colors hover:bg-[#0D7344]"
            >
              <Plus className="size-[14px] text-[#F2D07A]" aria-hidden />
              {t('features.materials.catalog.create')}
            </button>
          </>
        }
      />

      <section id="mo-materials-card" className="w-full overflow-hidden rounded-[16px] border border-[#E3EAE0] bg-white shadow-[0px_1px_2px_#06281B0A]">
        <div className="flex w-full flex-wrap items-center justify-between gap-3 px-4 py-[14px]">
          <div className="flex h-9 w-full max-w-[280px] items-center gap-[9px] rounded-[10px] border border-[#E7EEE3] bg-[#F7F9F5] px-[11px]">
            <Search className="size-[14px] shrink-0 text-[#9AAE9F]" aria-hidden />
            <input
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              onKeyDown={handleSearchKeyDown}
              placeholder={t('features.materials.catalog.searchPlaceholder')}
              aria-label={t('features.materials.catalog.searchPlaceholder')}
              className="min-w-0 flex-1 bg-transparent text-[11.5px] text-[#0B2E1F] outline-none placeholder:text-[#9AAE9F]"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label={t('features.materials.catalog.categorySelectLabel')}
              className="h-[26px] max-w-[190px] rounded-[8px] border border-[#E7EEE3] bg-[#F7F9F5] px-2 text-[10px] text-[#6B8175]"
              value={selectedCategory}
              onChange={(e) => {
                setSelectedCategory(e.target.value)
                setPage(1)
              }}
            >
              <option value="">{t('features.materials.catalog.allCategories')}</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <span className="flex w-fit items-center rounded-full bg-[#F1F6EE] px-[9px] py-1 text-[10px] font-bold text-[#4F7A61]">
              {t('features.materials.catalog.itemsCount', {
                defaultValue: '{{count}} vật tư',
                count: pageInfo.totalItems,
              })}
            </span>
          </div>
        </div>
        <div className="h-px w-full bg-[#ECF1E9]" />
        <div className="flex w-full items-center gap-3 bg-[#F7F9F5] px-4 py-[10px]">
          {[
            { key: 'code', label: t('features.materials.catalog.code'), w: 'w-[110px] shrink-0' },
            { key: 'name', label: t('features.materials.catalog.name'), w: 'min-w-0 flex-1' },
            { key: 'cat', label: t('features.materials.catalog.category'), w: 'w-[150px] shrink-0' },
            { key: 'unit', label: t('features.materials.catalog.unit'), w: 'w-[80px] shrink-0' },
            { key: 'status', label: t('common.status'), w: 'w-[120px] shrink-0' },
            { key: 'actions', label: t('common.actions'), w: 'w-[90px] shrink-0 text-right' },
          ].map((col) => (
            <span
              key={col.key}
              className={`${col.w} whitespace-nowrap font-mono text-[9px] font-semibold uppercase tracking-[1px] text-[#8C9F94]`}
            >
              {col.label}
            </span>
          ))}
        </div>

        {isPending ? (
          <p className="py-10 text-center font-mono text-xs text-[#8AA298]">{t('common.loading')}</p>
        ) : isError ? (
          <div className="flex flex-col items-center gap-3 py-10 text-center">
            <p className="text-[11.5px] text-[#B4483F]">
              {error instanceof Error ? error.message : t('features.materials.catalog.loadError')}
            </p>
            <Button variant="outline" size="sm" onClick={() => refetch()}>
              {t('common.retry')}
            </Button>
          </div>
        ) : materials.length === 0 ? (
          <div className="py-8">
            <EmptyState
              text={t('features.materials.catalog.empty')}
              action={
                <Button
                  size="sm"
                  onClick={() => {
                    setEditingItem(null)
                    setFormOpen(true)
                  }}
                  className="gap-2"
                >
                  <Plus className="size-4" /> {t('features.materials.catalog.createFirst')}
                </Button>
              }
            />
          </div>
        ) : (
          <>
            <ul className="flex w-full flex-col">
              {materials.map((m) => (
                <li
                  key={m.id}
                  onClick={(event) => {
                    if (isInteractiveTarget(event.target)) return
                    setDetailItem(m)
                  }}
                  onKeyDown={(event) => {
                    if (event.key !== 'Enter' && event.key !== ' ') return
                    if (isInteractiveTarget(event.target)) return
                    event.preventDefault()
                    setDetailItem(m)
                  }}
                  tabIndex={0}
                  className={`flex w-full items-center gap-3 border-b border-[#F0F4EC] px-4 py-[11px] last:border-0 ${CLICKABLE_ROW}`}
                >
                  <span className="w-[110px] shrink-0">
                    <span className="rounded-[5px] bg-[#F3F6F1] px-[6px] py-[2px] font-mono text-[9px] font-bold tracking-[0.5px] text-[#52705F]">
                      {m.code}
                    </span>
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-[11.5px] font-bold text-[#0B2E1F]">{m.name}</span>
                    {m.description && (
                      <span className="truncate text-[9.5px] text-[#A3B4A9]">{m.description}</span>
                    )}
                  </span>
                  <span className="w-[150px] shrink-0 truncate text-[10.5px] text-[#7C9287]">
                    {categoryNameMap.get(m.categoryId) || '—'}
                  </span>
                  <span className="w-[80px] shrink-0 font-mono text-[10px] text-[#6B8175]">{m.unit}</span>
                  <span className="w-[120px] shrink-0">
                    {m.status === 'ACTIVE' ? (
                      <span className="inline-flex items-center gap-[4px] rounded-full border border-[#CBE3D2] bg-[#E9F4EC] px-2 py-[3px] text-[9.5px] font-semibold text-[#1B6B45]">
                        <span className="size-[5px] rounded-full bg-[#12805A]" />
                        {t('features.materials.catalog.statusActive')}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-[4px] rounded-full border border-[#E4EAE0] bg-[#F3F6F1] px-2 py-[3px] text-[9.5px] font-semibold text-[#6B8175]">
                        <span className="size-[5px] rounded-full bg-[#A3B4A9]" />
                        {t('features.materials.catalog.statusInactive')}
                      </span>
                    )}
                  </span>
                  <span className="flex w-[90px] shrink-0 items-center justify-end gap-[4px]">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingItem(m)
                        setFormOpen(true)
                      }}
                      title={t('features.materials.catalog.editTitle')}
                      aria-label={t('features.materials.catalog.editTitle')}
                      className="grid size-6 place-items-center rounded-[7px] text-[#5C7468] transition-colors hover:bg-[#EDF4EA] hover:text-[#0A5C36]"
                    >
                      <Pencil className="size-[12px]" aria-hidden />
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleStatus(m)}
                      title={
                        m.status === 'ACTIVE'
                          ? t('features.materials.catalog.toggleInactive')
                          : t('features.materials.catalog.toggleActive')
                      }
                      aria-label={
                        m.status === 'ACTIVE'
                          ? t('features.materials.catalog.toggleInactive')
                          : t('features.materials.catalog.toggleActive')
                      }
                      className={`grid size-6 place-items-center rounded-[7px] transition-colors ${
                        m.status === 'ACTIVE'
                          ? 'text-[#A33F37] hover:bg-[#FBEDEA]'
                          : 'text-[#0A5C36] hover:bg-[#EDF4EA]'
                      }`}
                    >
                      {m.status === 'ACTIVE' ? (
                        <Ban className="size-[12px]" aria-hidden />
                      ) : (
                        <CheckCircle2 className="size-[12px]" aria-hidden />
                      )}
                    </button>
                  </span>
                </li>
              ))}
            </ul>

            <div className="flex flex-col items-center justify-between gap-3 border-t border-[#ECF1E9] px-4 py-[11px] sm:flex-row">
              <p className="text-[10.5px] text-[#96AAA0]">
                {t('features.materials.catalog.paginationInfo', {
                  from: (page - 1) * pageSize + 1,
                  to: Math.min(page * pageSize, pageInfo.totalItems),
                  total: pageInfo.totalItems,
                })}
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page <= 1}
                  aria-label={t('common.previous', { defaultValue: 'Trước' })}
                  className="grid size-6 place-items-center rounded-[7px] border border-[#DBE5D6] bg-white text-[#3F7F5B] disabled:opacity-40"
                >
                  <ChevronLeft className="size-3" aria-hidden />
                </button>
                <span className="font-mono text-[10px] text-[#6B8175]">
                  {page}/{Math.max(1, pageInfo.totalPages)}
                </span>
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.min(pageInfo.totalPages, p + 1))}
                  disabled={page >= pageInfo.totalPages}
                  aria-label={t('common.next', { defaultValue: 'Sau' })}
                  className="grid size-6 place-items-center rounded-[7px] border border-[#DBE5D6] bg-white text-[#3F7F5B] disabled:opacity-40"
                >
                  <ChevronRight className="size-3" aria-hidden />
                </button>
              </div>
            </div>
          </>
        )}
      </section>

      {/* Dialog create / edit material */}
      {formOpen && <MaterialCatalogFormDialog material={editingItem} onClose={() => setFormOpen(false)} />}

      <DetailDialog
        open={detailItem !== null}
        onClose={() => setDetailItem(null)}
        title={t('features.materials.catalog.detailTitle')}
        subtitle={detailItem?.code}
        fields={
          detailItem
            ? [
                { label: t('features.materials.catalog.code'), value: detailItem.code },
                { label: t('features.materials.catalog.name'), value: detailItem.name },
                {
                  label: t('features.materials.catalog.category'),
                  value: categoryNameMap.get(detailItem.categoryId) || '—',
                },
                { label: t('features.materials.catalog.unitFullName'), value: detailItem.unit },
                {
                  label: t('common.status'),
                  value:
                    detailItem.status === 'ACTIVE'
                      ? t('features.materials.catalog.statusActive')
                      : t('features.materials.catalog.statusInactive'),
                },
                { label: t('features.materials.catalog.desc'), value: detailItem.description || '—' },
              ]
            : []
        }
      />
    </div>
  )
}
