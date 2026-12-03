// Trình dựng công trình 3D theo lớp — GIAI ĐOẠN A (lưu cục bộ).
//
// Phạm vi trung thực:
// - Scene lưu trong localStorage CỦA TRÌNH DUYỆT NÀY (xem `repository.ts`).
//   Không chia sẻ giữa các tài khoản/thiết bị, chưa có phân quyền backend.
// - Liên kết nhiệm vụ chỉ lưu ID; trạng thái/priority/deadline đọc từ
//   TaskExecution (`useAreaTasks`). Assignee/tiến độ/nghiệm thu CHƯA có API.
// - Asset: repository chưa có file `.glb` → dùng primitive demo; cơ chế
//   manifest đã sẵn sàng (xem `assets.ts`).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useParams } from 'react-router-dom'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  ArrowLeft, Box, Copy, Download, Expand, FileJson, Hand, Lock, Move, RotateCcw, RotateCw, Save, Share2, Trash2, Unlock, X,
} from 'lucide-react'
import { useToast } from '@/components/ui/toast'
import { EmptyState } from '@/components/shared/EmptyState'
import { ConfirmDialog } from '@/components/shared/ConfirmDialog'
import { cn } from '@/lib/utils'
import { ApiError } from '@/lib/api'
import { useArea } from '@/features/areas/api'
import { useAuth } from '@/lib/auth'
import { useTasks } from '@/features/tasks/api'
import { TaskFormDialog } from '@/features/tasks/pages/TaskFormDialog'
import { useAssetCatalog } from '../assets'
import { syncSceneDesign } from '../designLink'
import { AssetLibrary } from '../components/AssetLibrary'
import { ShareTemplateDialog } from '../components/ShareTemplateDialog'
import {
  fetchSceneTemplate,
  useSceneTemplates,
  type SceneTemplateDto,
} from '@/features/sceneTemplates/api'
import { BuilderCanvas } from '../components/BuilderCanvas'
import type { BuilderExportApi, CanvasTransform } from '../components/BuilderCanvas'
import { LayerPanel } from '../components/LayerPanel'
import { itemsOfLayer, sortedLayers } from '../scene'
import { serializeScene } from '../serialize'
import { buildLayerTaskDraft } from '../layerTaskDraft'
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
  // 03/12/2026: thư viện có 2 nhóm — model lẻ (catalog) và template công trình dùng chung.
  const { data: templates = [], isPending: templatesPending } = useSceneTemplates()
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
    loadFailed,
    dirty,
    hasSaved,
    saveState,
    save,
    selectedItemIds,
    selectItem,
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
    snap,
    setSnap,
    placeAsset,
    transformItem,
    duplicate,
    remove,
    moveToLayer,
    setSelectionLocked,
    renameItem,
    toggleItemLocked,
  } = builder

  // Canvas sẵn sàng → nhận hàm xuất GLB (three.js sống trong canvas, không phải React state).
  const exportRef = useRef<BuilderExportApi | null>(null)
  const [exportingGlb, setExportingGlb] = useState(false)
  // Camera: chuột trái xoay quanh tâm (mặc định) hay di chuyển khung nhìn.
  const [panMode, setPanMode] = useState(false)

  const [draggingAssetId, setDraggingAssetId] = useState<string | null>(null)

  // ── 03/12/2026: template công trình dùng chung ────────────────────────────
  // `pendingTemplate` = template vừa tải xong, đang chờ người dùng xác nhận thay thế bản hiện tại.
  const [shareOpen, setShareOpen] = useState(false)
  const [pendingTemplate, setPendingTemplate] = useState<SceneTemplateDto | null>(null)
  const [applyingTemplateId, setApplyingTemplateId] = useState<string | null>(null)

  /** Chỉ trưởng khu / ban hành giáo / ADMIN được chia sẻ (khớp policy của BE). */
  const canShareTemplate = ['ADMIN', 'PARISH', 'LEADER'].includes((user?.rawRole ?? '').toUpperCase())

  /** Tải file về máy — dùng cho xuất GLB/JSON. */
  const downloadBlob = useCallback((blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = filename
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
  }, [])

  const sceneFileBase = useCallback(() => {
    const base = (area?.name ?? scene?.name ?? 'scene').trim() || 'scene'
    return base.replace(/[\\/:*?"<>|]+/g, '-')
  }, [area?.name, scene?.name])

  const exportGlb = useCallback(async () => {
    const api = exportRef.current
    if (!api) {
      toast(t('builder.exportGlbError'), 'alert')
      return
    }
    setExportingGlb(true)
    try {
      downloadBlob(await api.exportGlb(), `${sceneFileBase()}.glb`)
      toast(t('builder.exportGlbDone'))
    } catch {
      toast(t('builder.exportGlbError'), 'alert')
    } finally {
      setExportingGlb(false)
    }
  }, [downloadBlob, sceneFileBase, t, toast])

  const exportJson = useCallback(() => {
    if (!scene) return
    downloadBlob(
      new Blob([serializeScene(scene)], { type: 'application/json' }),
      `${sceneFileBase()}.json`,
    )
    toast(t('builder.exportJsonDone'))
  }, [downloadBlob, scene, sceneFileBase, t, toast])

  // Delete/Backspace xoá model đang chọn (bỏ qua khi đang gõ trong ô nhập).
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Delete' && event.key !== 'Backspace') return
      const target = event.target as HTMLElement | null
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return
      if (target?.isContentEditable) return
      if (selectedItemIds.length === 0) return
      event.preventDefault()
      remove()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [remove, selectedItemIds.length])
  // 02/12/2026: lớp đang mở form "Tạo nhiệm vụ cho lớp này" (null = đóng).
  const [taskLayerId, setTaskLayerId] = useState<string | null>(null)
  // 03/12/2026: tạo nhiệm vụ từ lớp cần bản thiết kế ĐÃ LƯU trên server — cảnh báo lưu trước.
  const [pendingTaskLayerId, setPendingTaskLayerId] = useState<string | null>(null)
  const taskDraft = useMemo(() => {
    if (!scene || !taskLayerId) return null
    const layer = scene.layers.find((row) => row.id === taskLayerId)
    if (!layer) return null
    const assetNames = Object.fromEntries(assets.map((asset) => [asset.id, asset.name]))
    return buildLayerTaskDraft(scene, layer, assetNames)
  }, [assets, scene, taskLayerId])

  // Lưu scene = lưu BẢN THIẾT KẾ của khu vực: đồng bộ thêm hồ sơ Design
  // (designType THREE_D) để trang Bản thiết kế hiển thị/duyệt được.
  const saveAll = useCallback(async (): Promise<boolean> => {
    try {
      await save()
    } catch (error) {
      // 409 = người khác vừa lưu (If-Match lệch): báo rõ để tải lại thay vì ghi đè.
      const conflict = error instanceof ApiError && error.status === 409
      toast(t(conflict ? 'builder.sceneConflict' : 'builder.saveError'), 'alert')
      return false
    }
    if (!scene || !user) return false
    try {
      // Tên hồ sơ thiết kế ưu tiên tên khu vực (scene có thể tạo trước khi tải xong area).
      syncSceneDesign({ areaId, scene, userId: user.id, title: area?.name ?? scene.name })
    } catch {
      toast(t('builder.designSyncError'), 'alert')
    }
    return true
  }, [area?.name, areaId, save, scene, t, toast, user])

  // 03/12/2026: gắn/bỏ gắn nhiệm vụ lưu NGAY lên server (trước đây chỉ lưu khi bấm Lưu).
  const onLinkTask = useCallback(
    (layerId: string, taskId: string) => {
      void builder.linkTask(layerId, taskId).catch((error) => {
        const conflict = error instanceof ApiError && error.status === 409
        toast(t(conflict ? 'builder.sceneConflict' : 'builder.saveError'), 'alert')
      })
    },
    [builder, t, toast],
  )

  const onUnlinkTask = useCallback(
    (layerId: string, taskId: string) => {
      void builder.unlinkTask(layerId, taskId).catch((error) => {
        const conflict = error instanceof ApiError && error.status === 409
        toast(t(conflict ? 'builder.sceneConflict' : 'builder.saveError'), 'alert')
      })
    },
    [builder, t, toast],
  )

  // Tạo nhiệm vụ từ lớp cần scene đã lên server: nếu còn thay đổi chưa lưu → hỏi lưu trước.
  const requestCreateTask = useCallback(
    (layerId: string) => {
      if (builder.dirty || !builder.hasSaved) {
        setPendingTaskLayerId(layerId)
        return
      }
      setTaskLayerId(layerId)
    },
    [builder.dirty, builder.hasSaved],
  )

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

  /**
   * 03/12/2026: tải template rồi hỏi xác nhận trước khi thay toàn bộ lớp/item hiện tại.
   * Không áp ngay để tránh mất bản đang dựng khi bấm nhầm.
   */
  const requestApplyTemplate = useCallback(
    (templateId: string) => {
      setApplyingTemplateId(templateId)
      void fetchSceneTemplate(templateId)
        .then((template) => setPendingTemplate(template))
        .catch((error) => {
          toast(error instanceof ApiError ? error.message : t('builder.templateLoadError'), 'alert')
        })
        .finally(() => setApplyingTemplateId(null))
    },
    [t, toast],
  )

  const confirmApplyTemplate = useCallback(() => {
    const template = pendingTemplate
    setPendingTemplate(null)
    if (!template) return
    builder.applyTemplate(template.scene)
    toast(t('builder.templateApplied', { name: template.name }))
  }, [builder, pendingTemplate, t, toast])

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
          : t('builder.save')

  if (loadFailed) {
    // Mất mạng/mất quyền khi đọc bản đã lưu: không mở editor trống để tránh ghi đè bản thật.
    return (
      <EmptyState
        text={t('builder.loadFailed')}
        onRetry={() => window.location.reload()}
        retryLabel={t('common.retry')}
      />
    )
  }

  if (isLoading || !scene) {
    return (
      <EmptyState text={t('builder.loading')} />
    )
  }

  const activeLayer = sortedLayers(scene).find((l) => l.id === activeLayerId) ?? null
  const activeItemCount = activeLayer ? itemsOfLayer(scene, activeLayer.id).length : 0

  return (
    <>
      <div className="mb-[12px] flex w-full flex-col items-start justify-between gap-[12px] lg:flex-row lg:items-center">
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
        <div className="flex shrink-0 flex-wrap items-center gap-[8px]">
          <Link
            to={backHref}
            className="flex h-9 items-center gap-[7px] rounded-[10px] border border-[#DBE5D6] bg-white px-3 text-[11.5px] font-semibold text-[#2C463A] transition-colors hover:bg-[#F4F8F1]"
          >
            <ArrowLeft className="size-[13px] text-[#3F7F5B]" aria-hidden />
            {t('builder.backToDesign')}
          </Link>
          <button
            type="button"
            onClick={() => void exportGlb()}
            disabled={exportingGlb}
            className="flex h-9 items-center gap-[7px] rounded-[10px] border border-[#DBE5D6] bg-white px-3 text-[11.5px] font-semibold text-[#2C463A] transition-colors hover:bg-[#F4F8F1] disabled:opacity-55"
          >
            <Download className="size-[13px] text-[#3F7F5B]" aria-hidden />
            {exportingGlb ? t('builder.exportingGlb') : t('builder.exportGlb')}
          </button>
          <button
            type="button"
            onClick={exportJson}
            className="flex h-9 items-center gap-[7px] rounded-[10px] border border-[#DBE5D6] bg-white px-3 text-[11.5px] font-semibold text-[#2C463A] transition-colors hover:bg-[#F4F8F1]"
          >
            <FileJson className="size-[13px] text-[#3F7F5B]" aria-hidden />
            {t('builder.exportJson')}
          </button>
          {canShareTemplate && (
            <button
              type="button"
              onClick={() => setShareOpen(true)}
              className="flex h-9 items-center gap-[7px] rounded-[10px] border border-[#DBE5D6] bg-white px-3 text-[11.5px] font-semibold text-[#2C463A] transition-colors hover:bg-[#F4F8F1]"
            >
              <Share2 className="size-[13px] text-[#3F7F5B]" aria-hidden />
              {t('builder.shareTemplate')}
            </button>
          )}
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
          disabled={selectedItemIds.length === 0 || selectedItemLocked}
          className="flex h-[26px] items-center gap-[5px] rounded-[7px] border border-[#E7EEE3] bg-white px-2 text-[11px] font-semibold text-[#2C463A] transition-colors hover:bg-[#F4F8F1] disabled:opacity-50"
        >
          <Copy className="size-[11px]" aria-hidden />
          {t('builder.duplicate')}
        </button>
        <button
          type="button"
          onClick={remove}
          disabled={selectedItemIds.length === 0 || selectedItemLocked}
          className="flex h-[26px] items-center gap-[5px] rounded-[7px] border border-[#EFCFC7] bg-[#FBEDEA] px-2 text-[11px] font-semibold text-[#A33F37] transition-colors hover:bg-[#F7DDD8] disabled:opacity-50"
        >
          <Trash2 className="size-[11px]" aria-hidden />
          {t('common.delete')}
        </button>
        <button
          type="button"
          onClick={() => setSelectionLocked(!selectedItemLocked)}
          disabled={selectedItemIds.length === 0}
          title={selectedItemLocked ? t('builder.unlockItems') : t('builder.lockItems')}
          className="flex h-[26px] items-center gap-[5px] rounded-[7px] border border-[#E7EEE3] bg-white px-2 text-[11px] font-semibold text-[#2C463A] transition-colors hover:bg-[#F4F8F1] disabled:opacity-50"
        >
          {selectedItemLocked ? <Unlock className="size-[11px]" aria-hidden /> : <Lock className="size-[11px]" aria-hidden />}
          {selectedItemLocked ? t('builder.unlockItems') : t('builder.lockItems')}
        </button>

        <span className="mx-1 h-5 w-px bg-[#ECF1E9]" aria-hidden />

        {/* Camera: xoay quanh tâm ↔ di chuyển sang chỗ khác (chuột phải / Shift+kéo vẫn pan được). */}
        <div className="flex gap-1 rounded-[9px] bg-[#EAF0E6] p-[3px]">
          <button
            type="button"
            onClick={() => setPanMode(false)}
            aria-pressed={!panMode}
            title={t('builder.cameraOrbitHint')}
            className={cn(
              'flex h-[26px] items-center gap-1.5 rounded-[7px] px-2 text-[11px] transition-colors',
              !panMode
                ? 'bg-white font-bold text-[#0A5C36] shadow-[0px_1px_3px_#06281B1A]'
                : 'font-medium text-[#7C9287] hover:text-[#0B2E1F]',
            )}
          >
            <RotateCw className="size-3.5" aria-hidden />
            {t('builder.cameraOrbit')}
          </button>
          <button
            type="button"
            onClick={() => setPanMode(true)}
            aria-pressed={panMode}
            title={t('builder.cameraPanHint')}
            className={cn(
              'flex h-[26px] items-center gap-1.5 rounded-[7px] px-2 text-[11px] transition-colors',
              panMode
                ? 'bg-white font-bold text-[#0A5C36] shadow-[0px_1px_3px_#06281B1A]'
                : 'font-medium text-[#7C9287] hover:text-[#0B2E1F]',
            )}
          >
            <Hand className="size-3.5" aria-hidden />
            {t('builder.cameraPan')}
          </button>
        </div>
        <button
          type="button"
          onClick={() => exportRef.current?.resetView()}
          title={t('builder.cameraResetHint')}
          className="flex h-[26px] items-center gap-[5px] rounded-[7px] border border-[#E7EEE3] bg-white px-2 text-[11px] font-semibold text-[#2C463A] transition-colors hover:bg-[#F4F8F1]"
        >
          <RotateCcw className="size-[11px]" aria-hidden />
          {t('builder.cameraReset')}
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

        <label
          className="flex items-center gap-1.5 text-[11px] font-semibold text-[#7C9287]"
          title={t('builder.snapGridHint')}
        >
          <input
            type="checkbox"
            checked={snap.grid}
            onChange={(event) => setSnap({ grid: event.target.checked })}
            className="size-3.5 accent-[#0A5C36]"
          />
          {t('builder.snapGrid')}
        </label>
        <select
          value={snap.gridStep}
          onChange={(event) => setSnap({ gridStep: Number(event.target.value) })}
          disabled={!snap.grid}
          aria-label={t('builder.gridStep')}
          title={t('builder.gridStep')}
          className="h-[26px] rounded-[7px] border border-[#E7EEE3] bg-white px-2 text-[11px] text-[#2C463A] focus-visible:border-[#0A5C36] focus-visible:outline-none disabled:opacity-50"
        >
          {[0.25, 0.5, 1].map((step) => (
            <option key={step} value={step}>
              {step} m
            </option>
          ))}
        </select>
        <label
          className="flex items-center gap-1.5 text-[11px] font-semibold text-[#7C9287]"
          title={t('builder.snapEdgeHint')}
        >
          <input
            type="checkbox"
            checked={snap.edge}
            onChange={(event) => setSnap({ edge: event.target.checked })}
            className="size-3.5 accent-[#0A5C36]"
          />
          {t('builder.snapEdge')}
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
          {dirty
            ? t('builder.unsaved')
            : hasSaved
              ? t('builder.savedHint')
              : t('builder.notSaved')}{' '}
          · {t('builder.counts', { layers: stats.layers, items: stats.items })}
        </span>
      </div>

      {/* 3 cột: thư viện (model + template) — canvas — lớp */}
      <div className="grid min-h-[540px] gap-3 lg:h-[calc(100vh-210px)] lg:grid-cols-[240px_minmax(0,1fr)_300px]">
        <div className="min-h-0">
          <AssetLibrary
            assets={assets}
            templates={templates}
            templatesPending={templatesPending}
            canShare={canShareTemplate}
            pendingAssetId={pendingAssetId}
            applyingTemplateId={applyingTemplateId}
            onPick={(assetId) => setPendingAssetId(assetId)}
            onDragStart={setDraggingAssetId}
            onDragEnd={() => setDraggingAssetId(null)}
            onApplyTemplate={requestApplyTemplate}
            onShareTemplate={() => setShareOpen(true)}
          />
        </div>

        <div className="relative min-h-[420px] overflow-hidden rounded-[18px] border border-[#DCE6D7] bg-[#0A1A13] shadow-[0px_2px_5px_#06281B12]">
          <BuilderCanvas
            scene={scene}
            assetById={byId}
            selectedItemIds={selectedItemIds}
            transformMode={transformMode}
            placeMode={placeMode}
            alignToSurface={alignToSurface}
            snap={snap}
            pendingAssetId={pendingAssetId}
            draggingAssetId={draggingAssetId}
            explode={explode}
            exportRef={exportRef}
            panMode={panMode}
            onSelect={(itemId, additive) => {
              selectItem(itemId, additive)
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
              {selectedItem.name ? `${selectedItem.name} · ` : ''}
              {selectedItem.id} · {selectedItem.assetId} · x{' '}
              {selectedItem.position.map((n) => n.toFixed(2)).join(' / ')}
              {selectedItemLocked && ` · ${t('builder.lockedBadge')}`}
            </div>
          )}
          {selectedItemIds.length > 1 && (
            <div className="absolute bottom-3 left-3 rounded-[8px] border border-[#E9B94959] bg-[#06281BCC] px-[10px] py-[5px] text-[9.5px] font-semibold text-[#F2D07A] backdrop-blur">
              {t('builder.selectedCount', { n: selectedItemIds.length })}
            </div>
          )}
        </div>

        <div className="min-h-0">
          <LayerPanel
            scene={scene}
            activeLayerId={activeLayerId}
            selectedItemIds={selectedItemIds}
            onSelectLayer={setActiveLayerId}
            onSelectItem={selectItem}
            onRenameItem={renameItem}
            onToggleItemLocked={toggleItemLocked}
            onMoveSelectionToLayer={moveToLayer}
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
            onLinkTask={onLinkTask}
            onUnlinkTask={onUnlinkTask}
            onCreateTask={requestCreateTask}
          />
        </div>
      </div>

      {taskLayerId && taskDraft ? (
        <TaskFormDialog
          fixedAreaId={areaId}
          initialLayerId={taskLayerId}
          initialTitle={taskDraft.title}
          initialWorkInstructions={taskDraft.instructions}
          onClose={() => {
            setTaskLayerId(null)
            // TaskFormDialog vừa gắn nhiệm vụ vào lớp (PUT scene) → đọc lại bản mới nhất.
            builder.reload()
          }}
        />
      ) : null}

      <ConfirmDialog
        open={pendingTaskLayerId !== null}
        title={t('builder.saveBeforeTaskTitle')}
        description={t('builder.saveBeforeTaskBody')}
        confirmLabel={t('builder.saveBeforeTaskConfirm')}
        onConfirm={() => {
          const layerId = pendingTaskLayerId
          setPendingTaskLayerId(null)
          if (!layerId) return
          void (async () => {
            const saved = await saveAll()
            if (saved) setTaskLayerId(layerId)
          })()
        }}
        onClose={() => setPendingTaskLayerId(null)}
      />

      {/* 03/12/2026: áp template dùng chung = thay toàn bộ lớp/item đang có → hỏi trước. */}
      <ConfirmDialog
        open={pendingTemplate !== null}
        title={t('builder.applyTemplateTitle', { name: pendingTemplate?.name ?? '' })}
        description={t('builder.applyTemplateBody', {
          layers: pendingTemplate?.layerCount ?? 0,
          items: pendingTemplate?.itemCount ?? 0,
        })}
        confirmLabel={t('builder.applyTemplateConfirm')}
        onConfirm={confirmApplyTemplate}
        onClose={() => setPendingTemplate(null)}
      />

      {scene && (
        <ShareTemplateDialog
          open={shareOpen}
          scene={scene}
          defaultName={area?.name ?? scene.name}
          onClose={() => setShareOpen(false)}
          onShared={(message) => toast(message)}
        />
      )}

      <p className="mt-3 rounded-[10px] border border-[#E9EFE6] bg-[#F7F9F5] p-[9px_12px] text-[10px] leading-[15px] text-[#7C9287]">{t('builder.scopeNote')}</p>
      <p className="mt-1 font-mono text-[10px] text-[#8AA298]">{t('builder.multiSelectHint')}</p>
      {activeLayer && (
        <p className="mt-1 font-mono text-[10px] text-[#8AA298]">
          {t('builder.activeLayerHint', { layer: activeLayer.name, n: activeItemCount })}
        </p>
      )}
    </>
  )
}
