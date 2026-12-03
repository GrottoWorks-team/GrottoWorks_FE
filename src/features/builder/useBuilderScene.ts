// Trạng thái editor: scene + selection + chế độ + lưu trữ.
//
// Toàn bộ thao tác hình học đi qua `scene.ts` (hàm thuần) nên hook này chỉ lo
// giữ state, gọi repository và đánh dấu "chưa lưu". Không chứa logic three.js.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { sceneRepository } from './repository'
import { serializeScene } from './serialize'
import {
  addItem,
  addLayer,
  applySceneDocument,
  createScene,
  duplicateItems,
  isItemLocked,
  linkTask,
  moveItemToLayer,
  moveLayer,
  removeItems,
  removeLayer,
  renameItem as renameItemInScene,
  renameLayer,
  setItemLocked as setItemLockedInScene,
  setLayerLocked,
  setLayerVisible,
  unlinkTask,
  updateItemTransform,
} from './scene'
import type { ConstructionScene, PlaceMode, TransformMode, Vec3 } from './types'
import { DEFAULT_SNAP_SETTINGS, sanitizeSnapSettings } from './snap'
import type { SnapSettings } from './snap'

export type SaveState = 'idle' | 'saving' | 'saved' | 'error'

/** Tuỳ chọn bám lưới/bám cạnh — KHÔNG phải dữ liệu thiết kế nên chỉ lưu cục bộ. */
const SNAP_STORAGE_KEY = 'grotto-builder-snap-v1'

function loadSnapSettings(): SnapSettings {
  try {
    const raw = window.localStorage.getItem(SNAP_STORAGE_KEY)
    if (raw) return sanitizeSnapSettings(JSON.parse(raw) as unknown)
  } catch {
    // localStorage bị chặn/hỏng → dùng mặc định, không làm hỏng editor.
  }
  return { ...DEFAULT_SNAP_SETTINGS }
}

export interface UseBuilderSceneArgs {
  workAreaId: string
  sceneName: string
  /** Tên các lớp mặc định khi chưa có scene đã lưu (đã dịch ở tầng UI). */
  defaultLayerNames: string[]
}

export function useBuilderScene({
  workAreaId,
  sceneName,
  defaultLayerNames,
}: UseBuilderSceneArgs) {
  const [scene, setScene] = useState<ConstructionScene | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [savedJson, setSavedJson] = useState<string | null>(null)
  const [saveState, setSaveState] = useState<SaveState>('idle')
  /** 03/12/2026: đọc lại scene từ server (vd. TaskFormDialog vừa gắn nhiệm vụ vào lớp). */
  const [loadToken, setLoadToken] = useState(0)
  /** 02/12/2026: tải bản đã lưu thất bại → chặn editor để không ghi đè bản thật bằng scene trống. */
  const [loadFailed, setLoadFailed] = useState(false)
  const [selectedItemIds, setSelectedItemIds] = useState<string[]>([])
  const [activeLayerId, setActiveLayerId] = useState<string | null>(null)
  const [transformMode, setTransformMode] = useState<TransformMode>('translate')
  const [placeMode, setPlaceMode] = useState<PlaceMode>('ground')
  const [alignToSurface, setAlignToSurface] = useState(true)
  const [pendingAssetId, setPendingAssetId] = useState<string | null>(null)
  const [explode, setExplode] = useState(0)

  // Bám lưới/bám cạnh: bật sẵn để model không bị lệch lẻ khi đặt/kéo.
  const [snap, setSnapState] = useState<SnapSettings>(loadSnapSettings)
  useEffect(() => {
    try {
      window.localStorage.setItem(SNAP_STORAGE_KEY, JSON.stringify(snap))
    } catch {
      // Chỉ là tuỳ chọn hiển thị — không lưu được cũng không ảnh hưởng thiết kế.
    }
  }, [snap])
  const setSnap = useCallback((patch: Partial<SnapSettings>) => {
    setSnapState((current) => sanitizeSnapSettings({ ...current, ...patch }))
  }, [])

  // ── Nạp scene đã lưu (hoặc tạo mới với các lớp mặc định) ────────────────
  useEffect(() => {
    let live = true
    setIsLoading(true)
    setLoadFailed(false)
    void sceneRepository
      .load(workAreaId)
      .then((loaded) => {
        if (!live) return
        const next =
          loaded ??
          createScene({
            id: `scene-${workAreaId}`,
            workAreaId,
            name: sceneName,
            layerNames: defaultLayerNames,
          })
        setScene(next)
        setSavedJson(loaded ? serializeScene(loaded) : null)
        setActiveLayerId(next.layers[0]?.id ?? null)
        setSelectedItemIds([])
      })
      .catch(() => {
        // Không đọc được bản đã lưu (mất mạng/mất quyền) → KHÔNG tạo scene rỗng để tránh
        // người dùng lưu đè bản thật bằng một công trình trống.
        if (!live) return
        setLoadFailed(true)
        setScene(null)
      })
      .finally(() => {
        if (live) setIsLoading(false)
      })
    return () => {
      live = false
    }
    // defaultLayerNames/sceneName chỉ dùng cho lần tạo mới đầu tiên.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workAreaId, loadToken])

  /** Tải lại scene đã lưu — dùng sau khi luồng khác (tạo nhiệm vụ) đã PUT lên server. */
  const reload = useCallback(() => setLoadToken((token) => token + 1), [])

  /** Áp một hàm thuần lên scene; giữ nguyên tham chiếu khi thao tác bị chặn. */
  const update = useCallback(
    (fn: (current: ConstructionScene) => ConstructionScene) => {
      setScene((current) => (current ? fn(current) : current))
      setSaveState('idle')
    },
    [],
  )

  const placeAsset = useCallback(
    (assetId: string, position: Vec3, rotation: Vec3) => {
      setScene((current) => {
        if (!current) return current
        const targetLayer = activeLayerId ?? current.layers[0]?.id
        if (!targetLayer) return current
        const { scene: next } = addItem(current, {
          assetId,
          layerId: targetLayer,
          position,
          rotation,
          scale: [1, 1, 1],
        })
        return next
      })
      setSaveState('idle')
    },
    [activeLayerId],
  )

  const transformItem = useCallback(
    (
      itemId: string,
      transform: { position: Vec3; rotation: Vec3; scale: Vec3 },
    ) => {
      update((current) => updateItemTransform(current, itemId, transform))
    },
    [update],
  )

  /** Chọn 1 model; `additive` = giữ nguyên lựa chọn cũ (Ctrl/Shift + click). */
  const selectItem = useCallback((itemId: string | null, additive = false) => {
    setSelectedItemIds((current) => {
      if (!itemId) return additive ? current : []
      if (!additive) return current.length === 1 && current[0] === itemId ? current : [itemId]
      return current.includes(itemId)
        ? current.filter((id) => id !== itemId)
        : [...current, itemId]
    })
  }, [])

  const duplicate = useCallback(() => {
    if (!scene || selectedItemIds.length === 0) return
    const { scene: next, itemIds } = duplicateItems(scene, selectedItemIds)
    if (next === scene) return
    setScene(next)
    if (itemIds.length > 0) setSelectedItemIds(itemIds)
    setSaveState('idle')
  }, [scene, selectedItemIds])

  const remove = useCallback(() => {
    if (!scene || selectedItemIds.length === 0) return
    const next = removeItems(scene, selectedItemIds)
    if (next === scene) return
    setScene(next)
    setSelectedItemIds([])
    setSaveState('idle')
  }, [scene, selectedItemIds])

  const moveToLayer = useCallback(
    (layerId: string) => {
      if (!scene || selectedItemIds.length === 0) return
      let next = scene
      for (const id of selectedItemIds) next = moveItemToLayer(next, id, layerId)
      if (next === scene) return
      setScene(next)
      setSaveState('idle')
    },
    [scene, selectedItemIds],
  )

  /** Khoá/mở khoá toàn bộ model đang chọn (bỏ qua item bị chặn bởi lớp khoá). */
  const setSelectionLocked = useCallback(
    (locked: boolean) => {
      update((current) => {
        let next = current
        for (const id of selectedItemIds) next = setItemLockedInScene(next, id, locked)
        return next
      })
    },
    [selectedItemIds, update],
  )

  const renameItem = useCallback(
    (itemId: string, name: string) =>
      update((current) => renameItemInScene(current, itemId, name)),
    [update],
  )

  /**
   * 03/12/2026: áp template công trình (scene nhiều lớp chia sẻ từ hệ thống) vào khu vực này.
   * Thay toàn bộ lớp + item bằng nội dung mẫu; người dùng vẫn phải bấm Lưu để ghi lên server.
   */
  const applyTemplate = useCallback(
    (document: Parameters<typeof applySceneDocument>[1]) => {
      update((current) => applySceneDocument(current, document))
      setSelectedItemIds([])
      setActiveLayerId('ly1')
    },
    [update],
  )

  /** Khoá/mở khoá một model (bị chặn khi lớp đang khoá). */
  const toggleItemLocked = useCallback(
    (itemId: string) =>
      update((current) =>
        setItemLockedInScene(current, itemId, !isItemLocked(current, itemId)),
      ),
    [update],
  )

  /** Lưu một scene bất kỳ lên server (dùng chung cho nút Lưu và thao tác gắn nhiệm vụ). */
  const persist = useCallback(async (next: ConstructionScene) => {
    setSaveState('saving')
    try {
      const saved = await sceneRepository.save(next)
      setScene(saved)
      setSavedJson(serializeScene(saved))
      setSaveState('saved')
      return saved
    } catch (error) {
      // Giữ nguyên scene trên màn hình để người dùng không mất phần vừa dựng.
      setSaveState('error')
      throw error
    }
  }, [])

  const save = useCallback(async () => {
    if (!scene) return
    await persist(scene)
  }, [scene, persist])

  /**
   * 03/12/2026: gắn/bỏ gắn nhiệm vụ phải lưu NGAY. Trước đây `linkTask` chỉ đổi state local nên nếu trưởng khu
   * không bấm Lưu, app TNV không thấy lớp mô hình của nhiệm vụ (taskIds rỗng dưới server).
   */
  const linkTaskNow = useCallback(
    async (layerId: string, taskId: string) => {
      if (!scene) return
      const next = linkTask(scene, layerId, taskId)
      setScene(next)
      await persist(next)
    },
    [scene, persist],
  )

  const unlinkTaskNow = useCallback(
    async (layerId: string, taskId: string) => {
      if (!scene) return
      const next = unlinkTask(scene, layerId, taskId)
      setScene(next)
      await persist(next)
    },
    [scene, persist],
  )

  const dirty = Boolean(scene && savedJson !== null && serializeScene(scene) !== savedJson)

  const selectedItems = useMemo(
    () => (scene ? scene.items.filter((item) => selectedItemIds.includes(item.id)) : []),
    [scene, selectedItemIds],
  )

  /** Model duy nhất đang chọn (chỉ khi chọn đúng 1) — dùng cho gizmo. */
  const selectedItem = selectedItems.length === 1 ? selectedItems[0] : null
  const selectedItemId = selectedItem?.id ?? null

  const selectedItemLocked = useMemo(() => {
    if (!scene || selectedItems.length === 0) return false
    return selectedItems.every((item) => isItemLocked(scene, item.id))
  }, [scene, selectedItems])

  return {
    scene,
    isLoading,
    /** Tải bản đã lưu thất bại → không cho dựng để tránh ghi đè bản thật. */
    loadFailed,
    dirty,
    /** Đã từng lưu vào repository chưa (phân biệt "đã lưu" và "chưa lưu lần nào"). */
    hasSaved: savedJson !== null,
    saveState,
    save,
    reload,
    // selection + chế độ
    selectedItemIds,
    selectItem,
    selectedItem,
    selectedItemId,
    selectedItems,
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
    // thao tác
    placeAsset,
    transformItem,
    duplicate,
    remove,
    moveToLayer,
    setSelectionLocked,
    renameItem,
    toggleItemLocked,
    applyTemplate,
    addLayer: (name: string) => update((s) => addLayer(s, name)),
    renameLayer: (layerId: string, name: string) => update((s) => renameLayer(s, layerId, name)),
    moveLayer: (layerId: string, delta: -1 | 1) => update((s) => moveLayer(s, layerId, delta)),
    toggleLayerVisible: (layerId: string, visible: boolean) =>
      update((s) => setLayerVisible(s, layerId, visible)),
    toggleLayerLocked: (layerId: string, locked: boolean) =>
      update((s) => setLayerLocked(s, layerId, locked)),
    deleteLayer: (layerId: string) => update((s) => removeLayer(s, layerId)),
    linkTask: linkTaskNow,
    unlinkTask: unlinkTaskNow,
  }
}
