// Trình dựng công trình 3D theo lớp — GIAI ĐOẠN A (lưu cục bộ).
//
// Phạm vi trung thực:
// - Scene lưu trong localStorage CỦA TRÌNH DUYỆT NÀY (xem `repository.ts`).
//   Không chia sẻ giữa các tài khoản/thiết bị, chưa có phân quyền backend.
// - Liên kết nhiệm vụ chỉ lưu ID; trạng thái/priority/deadline đọc từ
//   TaskExecution (`useAreaTasks`). Assignee/tiến độ/nghiệm thu CHƯA có API.
// - Asset: repository chưa có file `.glb` → dùng primitive demo; cơ chế
//   manifest đã sẵn sàng (xem `assets.ts`).
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useLocation, useParams } from 'react-router-dom'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  ArrowLeft, Box, Copy, Download, Expand, Move, RotateCw, Save, Trash2, X,
} from 'lucide-react'
import { useToast } from '@/components/ui/toast'
import { EmptyState } from '@/components/shared/EmptyState'
import { cn } from '@/lib/utils'
import { ApiError } from '@/lib/api'
import { useArea } from '@/features/areas/api'
import { useAuth } from '@/lib/auth'
import { useTasks } from '@/features/tasks/api'
import { useAssetCatalog } from '../assets'
import { syncSceneDesign } from '../designLink'
import { AssetLibrary } from '../components/AssetLibrary'
import { BuilderCanvas } from '../components/BuilderCanvas'
import type { CanvasTransform } from '../components/BuilderCanvas'
import { LayerPanel } from '../components/LayerPanel'
import { itemsOfLayer, sortedLayers } from '../scene'
import { useBuilderScene } from '../useBuilderScene'
import type { PlaceMode, TransformMode } from '../types'

const MODE_BUTTONS: { mode: TransformMode; icon: typeof Move; key: string }[] = [
  { mode: 'translate', icon: Move, key: 'builder.move' },
  { mode: 'rotate', icon: RotateCw, key: 'builder.rotate' },
  { mode: 'scale', icon: Expand, key: 'builder.scale' },
]

export default function BuilderPage() {
  const { t } = useTranslation()
  const toast = useToast()
  const { pathname } = useLocation()
  const { id: areaId = '' } = useParams()
  const { user } = useAuth()

  const { data: area } = useArea(areaId)
  const { assets, byId } = useAssetCatalog()
  const {
    data: tasks = [],
    isPending: tasksPending,
    error: tasksError,
  } = useTasks(areaId)
  const tasksNotFound = tasksError instanceof ApiError && tasksError.status === 404

  const builder = useBuilderScene({
    workAreaId: areaId,
    sceneName: area?.name ?? t('builder.defaultSceneName'),
    defaultLayerNames: [
      t('builder.defaultLayer.foundation'),
      t('builder.defaultLayer.structure'),
      t('builder.defaultLayer.cover'),
      t('builder.defaultLayer.decor'),
    ],
  })

  const {
    scene,
    isLoading,
    dirty,
    hasSaved,
    saveState,
    save,
    selectedItemId,
    setSelectedItemId,
    selectedItem,
    selectedItemLocked,
    activeLayerId,
    setActiveLayerId,
    transformMode,
    setTransformMode,
    placeMode,
    setPlaceMode,
    alignToSurface,
    setAlignToSurface,
    pendingAssetId,
    setPendingAssetId,
    explode,
    setExplode,
    placeAsset,
    transformItem,
    duplicate,
    remove,
  } = builder

  const [draggingAssetId, setDraggingAssetId] = useState<string | null>(null)

  // Lưu scene = lưu BẢN THIẾT KẾ của khu vực: đồng bộ thêm hồ sơ Design
  // (designType THREE_D) để trang Bản thiết kế hiển thị/duyệt được.
  const saveAll = useCallback(async () => {
    await save()
    if (!scene || !user) return
    try {
      // Tên hồ sơ thiết kế ưu tiên tên khu vực (scene có thể tạo trước khi tải xong area).
      syncSceneDesign({ areaId, scene, userId: user.id, title: area?.name ?? scene.name })
    } catch {
      toast(t('builder.designSyncError'), 'alert')
    }
  }, [area?.name, areaId, save, scene, t, toast, user])

  // Cảnh báo rời trang khi còn thay đổi chưa lưu.
  useEffect(() => {
    if (!dirty) return
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', handler)
    return () => window.removeEventListener('beforeunload', handler)
  }, [dirty])

  const prefix = pathname.startsWith('/parish') ? '/parish' : '/leader'
  const backHref = prefix === '/leader' ? '/leader/tasks' : '/parish/communities?tab=areas'

  const onPlace = useCallback(
    (assetId: string, position: [number, number, number], rotation: [number, number, number]) => {
      placeAsset(assetId, position, rotation)
      setPendingAssetId(null)
    },
    [placeAsset, setPendingAssetId],
  )

  const onTransform = useCallback(
    (itemId: string, transform: CanvasTransform) => transformItem(itemId, transform),
    [transformItem],
  )

  const onError = useCallback(
    (kind: 'context' | 'model') => {
      toast(
        kind === 'context' ? t('builder.error.webgl') : t('builder.error.model'),
        'alert',
      )
    },
    [t, toast],
  )

  const stats = useMemo(() => {
    if (!scene) return { layers: 0, items: 0 }
    return { layers: scene.layers.length, items: scene.items.length }
  }, [scene])

  const saveLabel =
    saveState === 'saving'
      ? t('builder.saving')
      : saveState === 'saved'
        ? t('builder.saved')
        : saveState === 'error'
          ? t('builder.saveError')
          : t('builder.saveBuild', { defaultValue: 'Lưu bản dựng' })

  if (isLoading || !scene) {
    return (
      <EmptyState text={t('builder.loading')} />
    )
  }

  const activeLayer = sortedLayers(scene).find((l) => l.id === activeLayerId) ?? null
  const activeItemCount = activeLayer ? itemsOfLayer(scene, activeLayer.id).length : 0

  return (
    <>
      <div className="mb-[12px] flex w-full flex-row items-center justify-between gap-[20px]">
        <div className="flex min-w-0 flex-1 items-center gap-[12px]">
          <span className="grid size-[34px] shrink-0 place-items-center rounded-[10px] border border-[#DBE5D6] bg-white">
            <Box className="size-[15px] text-[#3F7F5B]" aria-hidden />
          </span>
          <div className="flex min-w-0 flex-col gap-[2px]">
            <h1 className="truncate text-[20px] font-extrabold leading-[24px] tracking-[-0.6px] text-[#0B2E1F]">
              {area ? t('builder.titleWithArea', { area: area.name }) : t('builder.title')}
            </h1>
            <p className="text-[10.5px] text-[#8AA298]">{t('builder.sub')}</p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-[8px]">
          <Link
            to={backHref}
            className="flex h-9 items-center gap-[7px] rounded-[10px] border border-[#DBE5D6] bg-white px-3 text-[11.5px] font-semibold text-[#2C463A] transition-colors hover:bg-[#F4F8F1]"
          >
            <ArrowLeft className="size-[13px] text-[#3F7F5B]" aria-hidden />
            {t('builder.backToDesign')}
          </Link>
          <button
            type="button"
            onClick={() => {
              const payload = JSON.stringify(scene)
              const url = URL.createObjectURL(new Blob([payload], { type: 'application/json' }))
              const link = document.createElement('a')
              link.href = url
              link.download = `${area?.name ?? 'grotto-scene'}.json`
              link.click()
              URL.revokeObjectURL(url)
            }}
            className="flex h-9 items-center gap-[7px] rounded-[10px] border border-[#DBE5D6] bg-white px-3 text-[11.5px] font-semibold text-[#2C463A] transition-colors hover:bg-[#F4F8F1]"
          >
            <Download className="size-[13px] text-[#3F7F5B]" aria-hidden />
            {t('builder.saveLocal', { defaultValue: 'Lưu trên máy' })}
          </button>
          <button
            type="button"
            onClick={() => void saveAll()}
            disabled={saveState === 'saving'}
            className="flex h-9 items-center gap-[7px] rounded-[10px] bg-[#0A5C36] px-3 text-[11.5px] font-bold text-white transition-colors hover:bg-[#0D7344] disabled:opacity-55"
          >
            <Save className="size-[13px] text-[#F2D07A]" aria-hidden />
            {saveLabel}
          </button>
        </div>
      </div>

      {/* Thanh công cụ */}
      <div className="mb-[12px] flex flex-wrap items-center gap-2 rounded-[14px] border border-[#E3EAE0] bg-white px-[10px] py-2 shadow-[0px_1px_2px_#06281B0A]">
        <div className="flex gap-1 rounded-[9px] bg-[#EAF0E6] p-[3px]">
          {MODE_BUTTONS.map(({ mode, icon: Icon, key }) => (
            <button
              key={mode}
              type="button"
              onClick={() => setTransformMode(mode)}
              aria-pressed={transformMode === mode}
              title={t(key)}
              className={cn(
                'flex h-[26px] items-center gap-1.5 rounded-[7px] px-2 text-[11px] transition-colors',
                transformMode === mode
                  ? 'bg-white font-bold text-[#0A5C36] shadow-[0px_1px_3px_#06281B1A]'
                  : 'font-medium text-[#7C9287] hover:text-[#0B2E1F]',
              )}
            >
              <Icon className="size-3.5" aria-hidden />
              {t(key)}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={duplicate}
          disabled={!selectedItemId || selectedItemLocked}
          className="flex h-[26px] items-center gap-[5px] rounded-[7px] border border-[#E7EEE3] bg-white px-2 text-[11px] font-semibold text-[#2C463A] transition-colors hover:bg-[#F4F8F1] disabled:opacity-50"
        >
          <Copy className="size-[11px]" aria-hidden />
          {t('builder.duplicate')}
        </button>
        <button
          type="button"
          onClick={remove}
          disabled={!selectedItemId || selectedItemLocked}
          className="flex h-[26px] items-center gap-[5px] rounded-[7px] border border-[#EFCFC7] bg-[#FBEDEA] px-2 text-[11px] font-semibold text-[#A33F37] transition-colors hover:bg-[#F7DDD8] disabled:opacity-50"
        >
          <Trash2 className="size-[11px]" aria-hidden />
          {t('common.delete')}
        </button>

        <span className="mx-1 h-5 w-px bg-[#ECF1E9]" aria-hidden />

        <label className="flex items-center gap-1.5 text-[11px] font-semibold text-[#7C9287]">
          {t('builder.placeMode')}
          <select
            value={placeMode}
            onChange={(event) => setPlaceMode(event.target.value as PlaceMode)}
            className="h-[26px] rounded-[7px] border border-[#E7EEE3] bg-white px-2 text-[11px] text-[#2C463A] focus-visible:border-[#0A5C36] focus-visible:outline-none"
          >
            <option value="ground">{t('builder.placeGround')}</option>
            <option value="surface">{t('builder.placeSurface')}</option>
          </select>
        </label>
        <label className="flex items-center gap-1.5 text-[11px] font-semibold text-[#7C9287]">
          <input
            type="checkbox"
            checked={alignToSurface}
            onChange={(event) => setAlignToSurface(event.target.checked)}
            className="size-3.5 accent-[#0A5C36]"
          />
          {t('builder.alignSurface')}
        </label>

        <span className="mx-1 h-5 w-px bg-[#ECF1E9]" aria-hidden />

        <label className="flex items-center gap-2 text-[11px] font-semibold text-[#7C9287]">
          {t('builder.explode')}
          <input
            type="range"
            min={0}
            max={1}
            step={0.1}
            value={explode}
            onChange={(event) => setExplode(Number(event.target.value))}
            className="w-28 accent-[#0A5C36]"
          />
          <span className="w-8 font-mono text-[10.5px] text-[#0B2E1F]">{Math.round(explode * 100)}%</span>
        </label>

        <span className="ml-auto font-mono text-[10px] text-[#8AA298]">
          {dirty ? t('builder.unsaved') : hasSaved ? t('builder.savedHint') : t('builder.notSaved')} ·{' '}
          {t('builder.counts', { layers: stats.layers, items: stats.items })}
        </span>
      </div>

      {/* 3 cột: asset — canvas — lớp */}
      <div className="grid min-h-[540px] gap-3 lg:grid-cols-[220px_minmax(0,1fr)_300px]">
        <div className="min-h-0">
          <AssetLibrary
            assets={assets}
            pendingAssetId={pendingAssetId}
            onPick={(assetId) => setPendingAssetId(assetId)}
            onDragStart={setDraggingAssetId}
            onDragEnd={() => setDraggingAssetId(null)}
          />
        </div>

        <div className="relative min-h-[560px] overflow-hidden rounded-[18px] border border-[#DCE6D7] bg-[#0A1A13] shadow-[0px_2px_5px_#06281B12]">
          <BuilderCanvas
            scene={scene}
            assetById={byId}
            selectedItemId={selectedItemId}
            transformMode={transformMode}
            placeMode={placeMode}
            alignToSurface={alignToSurface}
            pendingAssetId={pendingAssetId}
            draggingAssetId={draggingAssetId}
            explode={explode}
            onSelect={(itemId) => {
              setSelectedItemId(itemId)
              if (itemId) {
                const item = scene.items.find((i) => i.id === itemId)
                if (item) setActiveLayerId(item.layerId)
              }
            }}
            onPlace={onPlace}
            onTransform={onTransform}
            onError={onError}
          />

          {pendingAssetId && (
            <div className="pointer-events-auto absolute left-1/2 top-3 flex -translate-x-1/2 items-center gap-2 rounded-[8px] border border-[#FFFFFF1F] bg-[#FFFFFF14] px-[10px] py-[5px] text-[10px] font-semibold text-[#9DBBA9] backdrop-blur">
              {t('builder.placeHint')}
              <button
                type="button"
                onClick={() => setPendingAssetId(null)}
                aria-label={t('common.cancel')}
                className="grid size-5 place-items-center rounded-full hover:bg-white/60"
              >
                <X className="size-3.5" aria-hidden />
              </button>
            </div>
          )}

          {selectedItem && (
            <div className="absolute bottom-3 left-3 rounded-[8px] border border-[#FFFFFF1F] bg-[#06281BCC] px-[10px] py-[5px] font-mono text-[9.5px] text-[#7FBFA0] backdrop-blur">
              {selectedItem.id} · {selectedItem.assetId} · x{' '}
              {selectedItem.position.map((n) => n.toFixed(2)).join(' / ')}
              {selectedItemLocked && ` · ${t('builder.lockedBadge')}`}
            </div>
          )}
        </div>

        <div className="min-h-0">
          <LayerPanel
            scene={scene}
            activeLayerId={activeLayerId}
            selectedItemId={selectedItemId}
            onSelectLayer={setActiveLayerId}
            onSelectItem={setSelectedItemId}
            onAddLayer={builder.addLayer}
            onRenameLayer={builder.renameLayer}
            onMoveLayer={builder.moveLayer}
            onToggleVisible={builder.toggleLayerVisible}
            onToggleLocked={builder.toggleLayerLocked}
            onDeleteLayer={builder.deleteLayer}
            tasks={tasks}
            tasksPending={tasksPending}
            tasksError={Boolean(tasksError)}
            tasksNotFound={tasksNotFound}
            onLinkTask={builder.linkTask}
            onUnlinkTask={builder.unlinkTask}
          />
        </div>
      </div>

      <p className="mt-3 rounded-[10px] border border-[#E9EFE6] bg-[#F7F9F5] p-[9px_12px] text-[10px] leading-[15px] text-[#7C9287]">{t('builder.scopeNote')}</p>
      {activeLayer && (
        <p className="mt-1 font-mono text-[10px] text-[#8AA298]">
          {t('builder.activeLayerHint', { layer: activeLayer.name, n: activeItemCount })}
        </p>
      )}
    </>
  )
}
