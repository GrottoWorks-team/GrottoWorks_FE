// Trang Quản lý Danh mục Vật tư (/material-officer/categories)
// C1: GET /api/v1/material-categories
// C2: POST /api/v1/material-categories
// C3: PATCH /api/v1/material-categories/{categoryId}
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { AlertCircle, Ban, CheckCircle2, Pencil, Plus, RefreshCw, Search } from 'lucide-react'
import { PageHeader } from '@/components/shared/PageHeader'
import { EmptyState } from '@/components/shared/EmptyState'
import { DetailDialog } from '@/components/shared/DetailDialog'
import { CLICKABLE_ROW, isInteractiveTarget } from '@/components/shared/rowActivation'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { useToast } from '@/components/ui/toast'
import {
  useCreateMaterialCategory,
  useMaterialCategories,
  useUpdateMaterialCategory,
} from '../api'
import type { MaterialCategoryDto } from '../api'

const categorySchema = z.object({
  code: z
    .string()
    .trim()
    .min(1, 'features.materials.categories.codeRequired')
    .max(50, 'features.materials.categories.codeMax')
    .regex(/^[A-Za-z0-9_-]+$/, 'features.materials.categories.codeRegex'),
  name: z
    .string()
    .trim()
    .min(1, 'features.materials.categories.nameRequired')
    .max(100, 'features.materials.categories.nameMax'),
  description: z.string().max(1000, 'features.materials.categories.descMax').optional(),
})

type CategoryFormData = z.infer<typeof categorySchema>

export default function MaterialCategoriesPage() {
  const { t } = useTranslation()
  const toast = useToast()

  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingCategory, setEditingCategory] = useState<MaterialCategoryDto | null>(null)
  const [detailCategory, setDetailCategory] = useState<MaterialCategoryDto | null>(null)
  const [query, setQuery] = useState('')

  const { data: categories = [], isPending, isError, error, refetch } = useMaterialCategories()
  const createCategory = useCreateMaterialCategory()
  const updateCategory = useUpdateMaterialCategory()

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<CategoryFormData>({
    resolver: zodResolver(categorySchema),
    defaultValues: {
      code: '',
      name: '',
      description: '',
    },
  })

  const openCreateDialog = () => {
    setEditingCategory(null)
    reset({
      code: '',
      name: '',
      description: '',
    })
    setDialogOpen(true)
  }

  const openEditDialog = (cat: MaterialCategoryDto) => {
    setEditingCategory(cat)
    reset({
      code: cat.code,
      name: cat.name,
      description: cat.description || '',
    })
    setDialogOpen(true)
  }

  const onSubmit = async (values: CategoryFormData) => {
    try {
      if (editingCategory) {
        // C3: PATCH /api/v1/material-categories/{categoryId}
        await updateCategory.mutateAsync({
          categoryId: editingCategory.id,
          name: values.name,
          description: values.description || null,
        })
        toast(t('features.materials.categories.updated'))
      } else {
        // C2: POST /api/v1/material-categories
        await createCategory.mutateAsync({
          code: values.code.toUpperCase(),
          name: values.name,
          description: values.description || null,
        })
        toast(t('features.materials.categories.created'))
      }
      setDialogOpen(false)
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : t('features.materials.categories.error')
      toast(message)
    }
  }

  const onToggleStatus = async (cat: MaterialCategoryDto) => {
    const nextStatus = cat.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE'
    try {
      await updateCategory.mutateAsync({
        categoryId: cat.id,
        status: nextStatus,
      })
      toast(
        nextStatus === 'ACTIVE'
          ? t('features.materials.categories.activated')
          : t('features.materials.categories.deactivated'),
      )
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : t('features.materials.categories.statusError')
      toast(message)
    }
  }

  const filtered = categories.filter((cat) => {
    const needle = query.trim().toLowerCase()
    if (!needle) return true
    return (
      cat.code.toLowerCase().includes(needle) ||
      cat.name.toLowerCase().includes(needle) ||
      (cat.description ?? '').toLowerCase().includes(needle)
    )
  })

  return (
    <div>
      <PageHeader
        title={t('features.materials.categories.title')}
        sub={t('features.materials.categories.sub')}
        actions={
          <button
            type="button"
            onClick={openCreateDialog}
            className="flex h-[38px] items-center gap-[7px] rounded-[11px] bg-[#0A5C36] px-3 text-[12px] font-bold text-white shadow-[0px_6px_14px_#0A5C362E] transition-colors hover:bg-[#0D7344]"
          >
            <Plus className="size-[14px]" aria-hidden />
            {t('features.materials.categories.create')}
          </button>
        }
      />

      <section id="mo-categories-card" className="w-full overflow-hidden rounded-[16px] border border-[#E3EAE0] bg-white shadow-[0px_1px_2px_#06281B0A]">
        <div className="flex w-full flex-wrap items-center justify-between gap-3 px-4 py-[14px]">
          <div className="flex h-9 w-full max-w-[260px] items-center gap-[9px] rounded-[10px] border border-[#E7EEE3] bg-[#F7F9F5] px-[11px]">
            <Search className="size-[14px] shrink-0 text-[#9AAE9F]" aria-hidden />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('features.materials.categories.searchHint', { defaultValue: 'Tìm theo mã, tên hoặc mô tả…' })}
              aria-label={t('features.materials.categories.searchHint', { defaultValue: 'Tìm theo mã, tên hoặc mô tả…' })}
              className="min-w-0 flex-1 bg-transparent text-[11.5px] text-[#0B2E1F] outline-none placeholder:text-[#9AAE9F]"
            />
          </div>
          <div className="flex w-fit items-center gap-2">
            <span className="flex w-fit items-center rounded-full bg-[#F1F6EE] px-[9px] py-1 text-[10px] font-bold text-[#4F7A61]">
              {t('features.materials.categories.groupCount', {
                defaultValue: '{{count}} nhóm',
                count: categories.length,
              })}
            </span>
            <button
              type="button"
              onClick={() => refetch()}
              aria-label={t('common.refresh', { defaultValue: 'Làm mới' })}
              className="grid size-6 place-items-center rounded-[7px] text-[#7C9287] transition-colors hover:bg-[#EDF4EA] hover:text-[#0A5C36]"
            >
              <RefreshCw className="size-[11px]" aria-hidden />
            </button>
          </div>
        </div>
        <div className="h-px w-full bg-[#ECF1E9]" />
        <div className="flex w-full items-center gap-3 bg-[#F7F9F5] px-4 py-[10px]">
          {[
            { key: 'code', label: t('features.materials.categories.code'), w: 'w-[130px] shrink-0' },
            { key: 'name', label: t('features.materials.categories.name'), w: 'min-w-0 flex-1' },
            { key: 'desc', label: t('features.materials.categories.desc'), w: 'min-w-0 flex-1' },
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
            <AlertCircle className="size-8 text-[#B4483F]/80" aria-hidden />
            <p className="text-[11.5px] text-[#B4483F]">
              {t('features.materials.categories.loadError')}
              {error instanceof Error ? ` — ${error.message}` : ''}
            </p>
            <Button variant="outline" size="sm" onClick={() => refetch()} className="gap-2">
              <RefreshCw className="size-4" /> {t('common.retry')}
            </Button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-8">
            <EmptyState
              text={t('features.materials.categories.empty')}
              action={
                <Button onClick={openCreateDialog} size="sm" className="gap-2">
                  <Plus className="size-4" /> {t('features.materials.categories.createFirst')}
                </Button>
              }
            />
          </div>
        ) : (
          <ul className="flex w-full flex-col">
            {filtered.map((cat) => (
              <li
                key={cat.id}
                onClick={(event) => {
                  if (isInteractiveTarget(event.target)) return
                  setDetailCategory(cat)
                }}
                onKeyDown={(event) => {
                  if (event.key !== 'Enter' && event.key !== ' ') return
                  if (isInteractiveTarget(event.target)) return
                  event.preventDefault()
                  setDetailCategory(cat)
                }}
                tabIndex={0}
                className={`flex w-full items-center gap-3 border-b border-[#F0F4EC] px-4 py-[11px] last:border-0 ${CLICKABLE_ROW}`}
              >
                <span className="w-[130px] shrink-0">
                  <span className="rounded-[5px] bg-[#F3F6F1] px-[6px] py-[2px] font-mono text-[9px] font-bold tracking-[0.5px] text-[#52705F]">
                    {cat.code}
                  </span>
                </span>
                <span className="min-w-0 flex-1 truncate text-[11.5px] font-bold text-[#0B2E1F]">{cat.name}</span>
                <span className="min-w-0 flex-1 truncate text-[10.5px] text-[#7C9287]">{cat.description || '—'}</span>
                <span className="w-[120px] shrink-0">
                  {cat.status === 'ACTIVE' ? (
                    <span className="inline-flex items-center gap-[4px] rounded-full border border-[#CBE3D2] bg-[#E9F4EC] px-2 py-[3px] text-[9.5px] font-semibold text-[#1B6B45]">
                      <span className="size-[5px] rounded-full bg-[#12805A]" />
                      {t('features.materials.categories.statusActive')}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-[4px] rounded-full border border-[#E4EAE0] bg-[#F3F6F1] px-2 py-[3px] text-[9.5px] font-semibold text-[#6B8175]">
                      <span className="size-[5px] rounded-full bg-[#A3B4A9]" />
                      {t('features.materials.categories.statusInactive')}
                    </span>
                  )}
                </span>
                <span className="flex w-[90px] shrink-0 items-center justify-end gap-[4px]">
                  <button
                    type="button"
                    onClick={() => openEditDialog(cat)}
                    aria-label={t('features.materials.categories.editTitle')}
                    title={t('features.materials.categories.editTitle')}
                    className="grid size-6 place-items-center rounded-[7px] text-[#5C7468] transition-colors hover:bg-[#EDF4EA] hover:text-[#0A5C36]"
                  >
                    <Pencil className="size-[12px]" aria-hidden />
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleStatus(cat)}
                    aria-label={
                      cat.status === 'ACTIVE'
                        ? t('features.materials.categories.toggleInactive')
                        : t('features.materials.categories.toggleActive')
                    }
                    title={
                      cat.status === 'ACTIVE'
                        ? t('features.materials.categories.toggleInactive')
                        : t('features.materials.categories.toggleActive')
                    }
                    className={`grid size-6 place-items-center rounded-[7px] transition-colors ${
                      cat.status === 'ACTIVE'
                        ? 'text-[#A33F37] hover:bg-[#FBEDEA]'
                        : 'text-[#0A5C36] hover:bg-[#EDF4EA]'
                    }`}
                  >
                    {cat.status === 'ACTIVE' ? <Ban className="size-[12px]" aria-hidden /> : <CheckCircle2 className="size-[12px]" aria-hidden />}
                  </button>
                </span>
              </li>
            ))}
          </ul>
        )}

        <div className="flex w-full items-center justify-between border-t border-[#ECF1E9] px-4 py-[11px]">
          <span className="text-[10.5px] text-[#96AAA0]">
            {t('features.materials.categories.groupFoot', {
              defaultValue: '{{shown}}/{{total}} nhóm danh mục',
              shown: filtered.length,
              total: categories.length,
            })}
          </span>
        </div>
      </section>

      {/* Create / Edit Dialog */}
      <Dialog
        closeOnBackdrop={false}
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        title={editingCategory ? t('features.materials.categories.dialogEdit') : t('features.materials.categories.dialogCreate')}
      >
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div>
            <Label htmlFor="cat-code">{t('features.materials.categories.code')} *</Label>
            <Input
              id="cat-code"
              {...register('code')}
              disabled={!!editingCategory}
              placeholder={t('features.materials.categories.codePlaceholder')}
              className="mt-1 font-mono uppercase"
            />
            {errors.code && <p className="text-xs text-destructive mt-1">{t(errors.code.message || '')}</p>}
            {editingCategory && (
              <p className="text-xs text-muted-foreground mt-1">{t('features.materials.categories.codeImmutable')}</p>
            )}
          </div>

          <div>
            <Label htmlFor="cat-name">{t('features.materials.categories.name')} *</Label>
            <Input
              id="cat-name"
              {...register('name')}
              placeholder={t('features.materials.categories.namePlaceholder')}
              className="mt-1"
            />
            {errors.name && <p className="text-xs text-destructive mt-1">{t(errors.name.message || '')}</p>}
          </div>

          <div>
            <Label htmlFor="cat-desc">{t('features.materials.categories.desc')}</Label>
            <Textarea
              id="cat-desc"
              {...register('description')}
              rows={3}
              placeholder={t('features.materials.categories.descPlaceholder')}
              className="mt-1"
            />
            {errors.description && (
              <p className="text-xs text-destructive mt-1">{t(errors.description.message || '')}</p>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? t('common.saving') : editingCategory ? t('common.update') : t('common.create')}
            </Button>
          </div>
        </form>
      </Dialog>

      <DetailDialog
        open={detailCategory !== null}
        onClose={() => setDetailCategory(null)}
        title={t('features.materials.categories.detailTitle')}
        subtitle={detailCategory?.code}
        fields={
          detailCategory
            ? [
                { label: t('features.materials.categories.code'), value: detailCategory.code },
                { label: t('features.materials.categories.name'), value: detailCategory.name },
                {
                  label: t('common.status'),
                  value:
                    detailCategory.status === 'ACTIVE'
                      ? t('features.materials.categories.statusActive')
                      : t('features.materials.categories.statusInactive'),
                },
                { label: t('features.materials.categories.desc'), value: detailCategory.description || '—' },
              ]
            : []
        }
      />
    </div>
  )
}
