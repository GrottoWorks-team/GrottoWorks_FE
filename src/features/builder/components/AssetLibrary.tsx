// Thư viện của builder — HAI nhóm rõ ràng (03/12/2026):
//
//  1. **Model** — từng mẫu `.glb` trong catalog dùng để lắp ghép/trang trí. Kéo (HTML5 DnD) hoặc bấm
//     để chọn rồi click lên canvas.
//  2. **Template** — cả một công trình nhiều lớp (`scene-templates`) do trưởng khu khác chia sẻ; bấm
//     "Áp dụng" để thay toàn bộ lớp + item của khu vực này bằng mẫu đó.
//
// Danh sách dài nên mỗi tab có ô tìm nhanh và vùng cuộn riêng (panel cao cố định) — trước đây danh sách
// làm cả trang dài ra nên không bao giờ thấy thanh cuộn.
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Box, Layers, MousePointerClick, Search, Share2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { SceneTemplateSummaryDto } from '@/features/sceneTemplates/api'
import type { AssetDefinition } from '../types'

type LibraryTab = 'models' | 'templates'

export function AssetLibrary({
  assets,
  templates,
  templatesPending,
  canShare,
  pendingAssetId,
  applyingTemplateId,
  onPick,
  onDragStart,
  onDragEnd,
  onApplyTemplate,
  onShareTemplate,
}: {
  assets: AssetDefinition[]
  templates: SceneTemplateSummaryDto[]
  templatesPending: boolean
  canShare: boolean
  pendingAssetId: string | null
  applyingTemplateId: string | null
  onPick: (assetId: string) => void
  onDragStart: (assetId: string) => void
  onDragEnd: () => void
  onApplyTemplate: (templateId: string) => void
  onShareTemplate: () => void
}) {
  const { t } = useTranslation()
  const [tab, setTab] = useState<LibraryTab>('models')
  const [query, setQuery] = useState('')

  const needle = query.trim().toLowerCase()

  const groups = useMemo(() => {
    const map = new Map<string, AssetDefinition[]>()
    for (const asset of assets) {
      if (needle && !`${asset.name} ${asset.category} ${asset.id}`.toLowerCase().includes(needle)) {
        continue
      }
      const list = map.get(asset.category) ?? []
      list.push(asset)
      map.set(asset.category, list)
    }
    return map
  }, [assets, needle])

  const visibleTemplates = useMemo(
    () =>
      templates.filter(
        (template) =>
          !needle || `${template.name} ${template.description ?? ''}`.toLowerCase().includes(needle),
      ),
    [templates, needle],
  )

  return (
    <div className="flex h-full min-h-0 flex-col rounded-card border border-border bg-card">
      <div className="flex items-center gap-2 border-b border-border px-3 py-2.5">
        <Box className="size-4 text-primary" aria-hidden />
        <p className="lbl-mono">{t('builder.library')}</p>
      </div>

      {/* Hai nhóm: model lẻ ↔ template công trình */}
      <div
        role="tablist"
        aria-label={t('builder.library')}
        className="flex gap-1 border-b border-border px-2 py-1.5"
      >
        {[
          { key: 'models' as const, icon: Box, label: t('builder.libraryModels'), count: assets.length },
          { key: 'templates' as const, icon: Layers, label: t('builder.libraryTemplates'), count: templates.length },
        ].map(({ key, icon: Icon, label, count }) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={cn(
              'flex flex-1 items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-[11px] font-semibold transition-colors',
              tab === key
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:bg-background hover:text-foreground',
            )}
          >
            <Icon className="size-3.5" aria-hidden />
            {label}
            <span
              className={cn(
                'rounded-full px-1.5 py-px font-mono text-[10px]',
                tab === key ? 'bg-white/20' : 'bg-muted',
              )}
            >
              {count}
            </span>
          </button>
        ))}
      </div>

      <div className="border-b border-border px-2 py-1.5">
        <label className="flex items-center gap-1.5 rounded-md border border-border bg-background px-2">
          <Search className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={tab === 'models' ? t('builder.searchModels') : t('builder.searchTemplates')}
            className="h-7 w-full bg-transparent text-xs text-foreground placeholder:text-muted-foreground focus-visible:outline-none"
          />
        </label>
      </div>

      {/* Vùng cuộn riêng: panel cao cố định nên danh sách dài vẫn có thanh cuộn */}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2">
        {tab === 'models' && (
          <>
            {assets.length === 0 && (
              // 03/12/2026: bỏ model demo local → thư viện chỉ có mẫu 3D đã phát hành trong catalog.
              <p className="px-1 py-2 text-[11px] leading-snug text-muted-foreground">
                {t('builder.assetsEmpty')}
              </p>
            )}
            {assets.length > 0 && groups.size === 0 && (
              <p className="px-1 py-2 text-[11px] leading-snug text-muted-foreground">
                {t('builder.searchEmpty')}
              </p>
            )}
            {[...groups.entries()].map(([category, list]) => (
              <div key={category} className="mb-3">
                <p className="lbl-mono mb-1.5 px-1">{t(category, { defaultValue: category })}</p>
                <div className="space-y-1.5">
                  {list.map((asset) => {
                    const active = pendingAssetId === asset.id
                    return (
                      <button
                        key={asset.id}
                        type="button"
                        draggable
                        onDragStart={(event) => {
                          event.dataTransfer.setData('text/plain', asset.id)
                          event.dataTransfer.effectAllowed = 'copy'
                          onDragStart(asset.id)
                        }}
                        onDragEnd={onDragEnd}
                        onClick={() => onPick(asset.id)}
                        aria-pressed={active}
                        className={cn(
                          'flex w-full cursor-grab items-center gap-2 rounded-md border px-2 py-1.5 text-left transition-colors active:cursor-grabbing',
                          active
                            ? 'border-primary bg-brand-pineLight'
                            : 'border-border hover:bg-background',
                        )}
                      >
                        <span
                          aria-hidden
                          className="grid size-8 shrink-0 place-items-center rounded border border-border"
                          style={{
                            background:
                              asset.primitive?.color ?? 'linear-gradient(135deg,#e9ecef,#ced4da)',
                          }}
                        >
                          {!asset.primitive && <Box className="size-4 text-white" />}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-xs font-semibold text-foreground">
                            {t(asset.name, { defaultValue: asset.name })}
                          </span>
                          <span className="block truncate text-[10px] text-muted-foreground">
                            {asset.source === 'DEMO_PRIMITIVE'
                              ? t('builder.assetDemo')
                              : t('builder.assetGlb')}
                          </span>
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>
            ))}
          </>
        )}

        {tab === 'templates' && (
          <>
            {canShare && (
              <button
                type="button"
                onClick={onShareTemplate}
                className="mb-2 flex w-full items-center justify-center gap-1.5 rounded-md border border-dashed border-primary/50 px-2 py-1.5 text-[11px] font-semibold text-brand-pine transition-colors hover:bg-brand-pineLight"
              >
                <Share2 className="size-3.5" aria-hidden />
                {t('builder.shareTemplate')}
              </button>
            )}
            {templatesPending && (
              <p className="px-1 py-2 text-[11px] text-muted-foreground">{t('builder.templatesLoading')}</p>
            )}
            {!templatesPending && templates.length === 0 && (
              <p className="px-1 py-2 text-[11px] leading-snug text-muted-foreground">
                {t('builder.templatesEmpty')}
              </p>
            )}
            {!templatesPending && templates.length > 0 && visibleTemplates.length === 0 && (
              <p className="px-1 py-2 text-[11px] leading-snug text-muted-foreground">
                {t('builder.searchEmpty')}
              </p>
            )}
            <div className="space-y-1.5">
              {visibleTemplates.map((template) => {
                const applying = applyingTemplateId === template.id
                return (
                  <div
                    key={template.id}
                    className="rounded-md border border-border px-2 py-1.5 transition-colors hover:bg-background"
                  >
                    <div className="flex items-start gap-1.5">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-xs font-semibold text-foreground">
                          {template.name}
                        </span>
                        <span className="block truncate text-[10px] text-muted-foreground">
                          {t('builder.templateCounts', {
                            layers: template.layerCount,
                            items: template.itemCount,
                          })}
                        </span>
                      </span>
                      {template.status !== 'PUBLISHED' && (
                        <span className="shrink-0 rounded-full bg-muted px-1.5 py-px text-[10px] font-semibold uppercase text-muted-foreground">
                          {t(`builder.templateStatus.${template.status.toLowerCase()}`, {
                            defaultValue: template.status,
                          })}
                        </span>
                      )}
                    </div>
                    {template.description && (
                      <p className="mt-1 line-clamp-2 text-[10px] leading-snug text-muted-foreground">
                        {template.description}
                      </p>
                    )}
                    <button
                      type="button"
                      onClick={() => onApplyTemplate(template.id)}
                      disabled={applying || applyingTemplateId !== null}
                      className={cn(
                        'mt-1.5 w-full rounded border border-primary/40 px-2 py-1 text-[11px] font-semibold text-brand-pine transition-colors hover:bg-brand-pineLight',
                        (applying || applyingTemplateId !== null) && 'cursor-not-allowed opacity-60',
                      )}
                    >
                      {applying ? t('builder.applyingTemplate') : t('builder.applyTemplate')}
                    </button>
                  </div>
                )
              })}
            </div>
          </>
        )}
      </div>

      <p className="flex items-start gap-1.5 border-t border-border px-3 py-2 text-[11px] leading-snug text-muted-foreground">
        <MousePointerClick className="mt-px size-3.5 shrink-0" aria-hidden />
        {tab === 'models' ? t('builder.assetHint') : t('builder.templateHint')}
      </p>
    </div>
  )
}
