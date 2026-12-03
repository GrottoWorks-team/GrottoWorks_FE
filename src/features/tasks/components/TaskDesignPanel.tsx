import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Boxes, ChevronRight, Layers } from 'lucide-react'
import { ScenePreview } from '@/features/builder/components/ScenePreview'
import { sceneRepository } from '@/features/builder/repository'
import type { ConstructionScene } from '@/features/builder/types'

/**
 * Dải "Thiết kế khu vực" gọn theo Pen: một hàng 34px icon + nhãn mono + mô tả
 * + nút "Mở trình dựng 3D". Chỉ khi khu đã có bản dựng mới mở thêm khung xem trước
 * — bản trống không chiếm nửa màn hình.
 */
export function TaskDesignPanel({
  workAreaId,
  taskId,
  builderHref,
  readOnly = false,
}: {
  workAreaId: string
  taskId?: string
  builderHref: string
  readOnly?: boolean
}) {
  const { t } = useTranslation()
  const [scene, setScene] = useState<ConstructionScene | null | 'missing'>(null)

  useEffect(() => {
    let live = true
    void sceneRepository
      .load(workAreaId)
      .then((loaded) => {
        if (live) setScene(loaded ?? 'missing')
      })
      .catch(() => {
        // Không đọc được bản đã lưu (mất mạng/mất quyền) → coi như chưa có, không làm sập trang.
        if (live) setScene('missing')
      })
    return () => {
      live = false
    }
  }, [workAreaId])

  const linkedLayers = useMemo(() => {
    if (!scene || scene === 'missing') return []
    return scene.layers.filter((layer) =>
      taskId ? layer.taskIds.includes(taskId) : layer.taskIds.length > 0,
    )
  }, [scene, taskId])

  const missing = scene === 'missing'
  const hasScene = scene !== null && scene !== 'missing'

  return (
    <section className="w-full overflow-hidden rounded-[14px] border border-[#E3EAE0] bg-white shadow-[0px_1px_2px_#06281B0A]">
      <div className="flex w-full flex-wrap items-center justify-between gap-3 p-[14px_16px]">
        <div className="flex min-w-0 items-center gap-[12px]">
          <span className="grid size-[34px] shrink-0 place-items-center rounded-[11px] border border-[#DDE8D6] bg-[#EDF4EA]">
            <Boxes className="size-[15px] text-[#3F7F5B]" aria-hidden />
          </span>
          <div className="flex min-w-0 flex-col gap-[2px]">
            <span className="font-mono text-[8.5px] font-semibold uppercase tracking-[1.1px] text-[#8C9F94]">
              {t('features.tasks.designPanelTitle')}
            </span>
            <span className="min-w-0 truncate text-[11px] text-[#5C7468]">
              {!scene
                ? t('common.loading')
                : missing
                  ? t('features.dashboards.designEmpty')
                  : t('features.tasks.linkedDesignLayers')}
            </span>
          </div>
        </div>
        {!readOnly ? (
          <Link
            to={builderHref}
            className="flex h-8 shrink-0 items-center gap-[6px] rounded-[9px] border border-[#DDE7D8] bg-white px-[12px] text-[11px] font-bold text-[#0A5C36] transition-colors hover:bg-[#F4F8F1]"
          >
            {t('features.dashboards.openBuilder')}
            <ChevronRight className="size-[11px]" aria-hidden />
          </Link>
        ) : null}
      </div>

      {linkedLayers.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 border-t border-[#ECF1E9] px-4 py-2.5">
          <Layers className="size-3.5 text-[#8AA298]" aria-hidden />
          <span className="text-[10.5px] text-[#7C9287]">{t('features.tasks.linkedDesignLayers')}</span>
          {linkedLayers.map((layer) => (
            <span
              key={layer.id}
              className="rounded-[6px] bg-[#F3F6F1] px-2 py-1 font-mono text-[9px] font-semibold text-[#52705F]"
            >
              {layer.name}
            </span>
          ))}
        </div>
      )}

      {hasScene && (
        <div className="border-t border-[#ECF1E9] p-3">
          <ScenePreview workAreaId={workAreaId} builderHref={builderHref} className="overflow-hidden" />
        </div>
      )}
    </section>
  )
}
