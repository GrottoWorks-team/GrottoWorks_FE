// Canvas 3D của Layer Builder — three.js thuần (không R3F), theo đúng pattern
// `ModelReviewCanvas.tsx`: GLTFLoader + OrbitControls + Raycaster + dispose GPU.
//
// Trách nhiệm: dựng scene, nạp asset, chọn/đặt item, gizmo transform, ghost
// preview khi kéo, tách lớp (chỉ dịch group của layer — KHÔNG ghi vào transform
// item). Mọi thay đổi dữ liệu đều báo ngược lên cha qua callback; canvas không
// tự sửa scene.
//
// Quy ước toạ độ: Y là trục đứng, mặt đất Y = 0, gốc của mỗi item là TÂM ĐÁY
// (đã chuẩn hoá bằng bounding box sau khi nạp — không giả định pivot của model).
import { useEffect, useRef, useState } from 'react'
import type { RefObject } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { fetchFileContent } from '@/features/files/api'
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js'
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { cn } from '@/lib/utils'
import { snapPosition } from '../snap'
import type { Aabb, SnapSettings } from '../snap'
import type {
  AssetDefinition,
  ConstructionScene,
  PlaceMode,
  TransformMode,
  Vec3,
} from '../types'

export interface CanvasTransform {
  position: Vec3
  rotation: Vec3
  scale: Vec3
}

/** Hàm canvas cung cấp cho trang dựng (xuất file / điều khiển camera) — không có state React. */
export interface BuilderExportApi {
  /** Xuất các model đang hiển thị (trừ lưới/nền/gizmo) thành GLB nhị phân. */
  exportGlb: () => Promise<Blob>
  /** Đưa camera + tâm xoay về vị trí mặc định (giữa khu vực). */
  resetView: () => void
}

export interface BuilderCanvasProps {
  scene: ConstructionScene
  assetById: Map<string, AssetDefinition>
  /** Các model đang chọn (Ctrl/Shift + click để chọn thêm). */
  selectedItemIds: string[]
  transformMode: TransformMode
  placeMode: PlaceMode
  /** Căn item theo pháp tuyến bề mặt khi đặt lên mesh khác. */
  alignToSurface: boolean
  /**
   * Bám lưới + bám cạnh/mặt khi đặt hoặc kéo gizmo. Không truyền = tắt snap
   * (dùng cho chế độ chỉ xem ở trang Bản thiết kế).
   */
  snap?: SnapSettings
  /** Asset đang chờ đặt bằng click (đã chọn trong thư viện). */
  pendingAssetId: string | null
  /** Asset đang bị kéo từ thư viện — dùng để vẽ ghost đúng kích thước. */
  draggingAssetId: string | null
  /** 0..1 — hệ số tách lớp (exploded view). */
  explode: number
  /** Chọn model; `additive` = giữ lựa chọn cũ (Ctrl/Cmd/Shift + click). */
  onSelect: (itemId: string | null, additive: boolean) => void
  onPlace: (assetId: string, position: Vec3, rotation: Vec3) => void
  onTransform: (itemId: string, transform: CanvasTransform) => void
  /** Lỗi WebGL (không tạo được context) hoặc lỗi tải model. */
  onError?: (kind: 'context' | 'model') => void
  /** Chỉ xem: không gắn gizmo, không đặt/không sửa item (dùng ở trang Bản thiết kế). */
  readOnly?: boolean
  /**
   * Chế độ chuột trái: `false` = xoay quanh tâm (mặc định), `true` = DI CHUYỂN khung nhìn.
   * Chuột phải và Shift+kéo luôn di chuyển được dù đang ở chế độ nào.
   */
  panMode?: boolean
  /** Nhận hàm xuất file sau khi canvas sẵn sàng. */
  exportRef?: RefObject<BuilderExportApi | null>
  className?: string
}

interface Runtime {
  host: HTMLDivElement
  renderer: THREE.WebGLRenderer
  scene3: THREE.Scene
  camera: THREE.PerspectiveCamera
  controls: OrbitControls
  gizmo: TransformControls
  root: THREE.Group
  layerGroups: Map<string, THREE.Group>
  itemObjects: Map<string, THREE.Object3D>
  materials: Map<string, THREE.Material>
  templates: Map<string, THREE.Object3D>
  templateLoads: Map<string, Promise<THREE.Object3D | null>>
  ghost: THREE.LineSegments
  /** Khung bao từng model đang chọn. */
  selections: THREE.BoxHelper[]
  ground: THREE.Mesh
  raycaster: THREE.Raycaster
  dispose: () => void
}

const UP = new THREE.Vector3(0, 1, 0)
const EXPLODE_STEP = 2
const DEFAULT_CAMERA = new THREE.Vector3(7, 6, 9)
const DEFAULT_TARGET = new THREE.Vector3(0, 0.6, 0)

/**
 * Chuột trái = xoay (orbit) hoặc di chuyển (pan) tuỳ chế độ; chuột phải luôn pan.
 * Tablet/mobile: 1 ngón = chế độ đang chọn, 2 ngón = pan + zoom.
 */
function applyPointerMode(controls: OrbitControls, pan: boolean): void {
  controls.mouseButtons = {
    LEFT: pan ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE,
    MIDDLE: THREE.MOUSE.DOLLY,
    RIGHT: THREE.MOUSE.PAN,
  }
  controls.touches = { ONE: pan ? THREE.TOUCH.PAN : THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN }
}

/** Dịch model để TÂM ĐÁY trùng gốc toạ độ (pivot model rất khác nhau). */
function anchorBottom(group: THREE.Object3D): void {
  group.updateMatrixWorld(true)
  const box = new THREE.Box3().setFromObject(group)
  if (box.isEmpty()) return
  const center = box.getCenter(new THREE.Vector3())
  const dy = Number.isFinite(box.min.y) ? box.min.y : 0
  for (const child of group.children) {
    child.position.x -= center.x
    child.position.z -= center.z
    child.position.y -= dy
  }
  group.updateMatrixWorld(true)
}

function primitiveMesh(def: AssetDefinition, material: THREE.Material): THREE.Mesh {
  const spec = def.primitive!
  const [w, h, d] = spec.size
  let geometry: THREE.BufferGeometry
  switch (spec.kind) {
    case 'CYLINDER':
      geometry = new THREE.CylinderGeometry(w / 2, w / 2, h, 28)
      break
    case 'CONE':
      geometry = new THREE.ConeGeometry(w / 2, h, 28)
      break
    case 'SPHERE':
      geometry = new THREE.SphereGeometry(w / 2, 28, 18)
      break
    default:
      geometry = new THREE.BoxGeometry(w, h, d)
  }
  const mesh = new THREE.Mesh(geometry, material)
  // `ownGeometry` = hình học tạo riêng cho instance này → được dispose khi xoá.
  mesh.userData.ownGeometry = true
  return mesh
}

function disposeItemObject(object: THREE.Object3D): void {
  object.traverse((child) => {
    const mesh = child as THREE.Mesh
    if (mesh.isMesh && mesh.userData.ownGeometry) mesh.geometry?.dispose()
  })
}

export function BuilderCanvas(props: BuilderCanvasProps) {
  const {
    scene,
    assetById,
    selectedItemIds,
    transformMode,
    placeMode,
    alignToSurface,
    snap,
    pendingAssetId,
    draggingAssetId,
    explode,
    onSelect,
    onPlace,
    onTransform,
    onError,
    readOnly = false,
    exportRef,
    panMode = false,
    className,
  } = props

  const hostRef = useRef<HTMLDivElement>(null)
  const rtRef = useRef<Runtime | null>(null)
  const [status, setStatus] = useState<'init' | 'ready' | 'error'>('init')

  // Callback/prop mới nhất cho handler gắn một lần lúc mount.
  const liveRef = useRef({
    placeMode,
    alignToSurface,
    snap,
    pendingAssetId,
    onSelect,
    onPlace,
    onError,
    readOnly,
    panMode,
  })
  liveRef.current = {
    placeMode,
    alignToSurface,
    snap,
    pendingAssetId,
    onSelect,
    onPlace,
    onError,
    readOnly,
    panMode,
  }

  // Tham chiếu mới nhất của dữ liệu mà handler cần (không gây dựng lại scene).
  const assetByIdRef = useRef(assetById)
  assetByIdRef.current = assetById
  const draggingRef = useRef(draggingAssetId)
  draggingRef.current = draggingAssetId

  // ── 1. Dựng hạ tầng WebGL (một lần) ──────────────────────────────────────
  useEffect(() => {
    const host = hostRef.current
    if (!host) return

    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false })
    } catch {
      setStatus('error')
      liveRef.current.onError?.('context')
      return
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.domElement.style.display = 'block'
    renderer.domElement.style.width = '100%'
    renderer.domElement.style.height = '100%'
    renderer.domElement.style.touchAction = 'none'
    host.appendChild(renderer.domElement)

    const scene3 = new THREE.Scene()
    scene3.background = new THREE.Color('#f4f6f6')

    const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 500)
    camera.position.set(7, 6, 9)

    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = true
    controls.dampingFactor = 0.08
    controls.target.set(0, 0.6, 0)
    controls.maxPolarAngle = Math.PI / 2 - 0.02
    // Camera quay quanh TÂM (orbit) nhưng phải DI CHUYỂN được sang chỗ khác để nhìn chỗ khuất:
    // chuột phải (hoặc Shift + kéo, hoặc nút "Di chuyển") = pan; 2 ngón trên mobile = pan + zoom.
    controls.enablePan = true
    controls.screenSpacePanning = true
    controls.mouseButtons = {
      LEFT: THREE.MOUSE.ROTATE,
      MIDDLE: THREE.MOUSE.DOLLY,
      RIGHT: THREE.MOUSE.PAN,
    }
    controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN }
    controls.minDistance = 1.5
    controls.maxDistance = 160
    controls.update()

    scene3.add(new THREE.HemisphereLight(0xffffff, 0x9aa5b1, 1.1))
    const dir = new THREE.DirectionalLight(0xffffff, 1.6)
    dir.position.set(6, 12, 8)
    scene3.add(dir)

    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(120, 120),
      new THREE.MeshStandardMaterial({ color: '#e9edee', roughness: 1 }),
    )
    ground.rotation.x = -Math.PI / 2
    ground.userData.isGround = true
    scene3.add(ground)

    const grid = new THREE.GridHelper(60, 60, 0xc7d2d4, 0xdfe6e8)
    grid.position.y = 0.002
    scene3.add(grid)

    const root = new THREE.Group()
    scene3.add(root)

    const gizmo = new TransformControls(camera, renderer.domElement)
    gizmo.setSize(0.9)
    scene3.add(gizmo.getHelper())

    const ghost = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)),
      new THREE.LineBasicMaterial({ color: 0x0a5c36 }),
    )
    ghost.visible = false
    scene3.add(ghost)

    const rt: Runtime = {
      host,
      renderer,
      scene3,
      camera,
      controls,
      gizmo,
      root,
      layerGroups: new Map(),
      itemObjects: new Map(),
      materials: new Map(),
      templates: new Map(),
      templateLoads: new Map(),
      ghost,
      selections: [],
      ground,
      raycaster: new THREE.Raycaster(),
      dispose: () => undefined,
    }
    rtRef.current = rt

    const resize = () => {
      const w = host.clientWidth || 1
      const h = host.clientHeight || 1
      renderer.setSize(w, h, false)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
    }
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(host)

    renderer.setAnimationLoop(() => {
      controls.update()
      for (const helper of rt.selections) helper.update()
      renderer.render(scene3, camera)
    })

    // Chế độ chuột trái hiện tại (nút "Xoay"/"Di chuyển" ở toolbar).
    applyPointerMode(controls, liveRef.current.panMode)

    // Gizmo kéo ↔ camera: tắt orbit khi đang kéo để không xoay camera oan.
    const onGizmoDown = () => {
      controls.enabled = false
    }
    const onGizmoUp = () => {
      controls.enabled = true
      const object = gizmo.object
      const itemId = object?.userData.itemId as string | undefined
      if (!object || !itemId) return
      onTransform(itemId, {
        position: [object.position.x, object.position.y, object.position.z],
        rotation: [object.rotation.x, object.rotation.y, object.rotation.z],
        scale: [object.scale.x, object.scale.y, object.scale.z],
      })
    }
    gizmo.addEventListener('mouseDown', onGizmoDown)
    gizmo.addEventListener('mouseUp', onGizmoUp)

    // ── Raycast helpers ────────────────────────────────────────────────────
    const toNdc = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect()
      return new THREE.Vector2(
        ((clientX - rect.left) / rect.width) * 2 - 1,
        -((clientY - rect.top) / rect.height) * 2 + 1,
      )
    }

    const itemIdAt = (object: THREE.Object3D | null): string | null => {
      let current: THREE.Object3D | null = object
      while (current) {
        const id = current.userData.itemId as string | undefined
        if (id) return id
        current = current.parent
      }
      return null
    }

    // ── Snap helpers ───────────────────────────────────────────────────────
    // Hộp bao trong toạ độ "lớp": bỏ offset tách lớp (exploded view chỉ dịch
    // group của layer khi hiển thị) để toạ độ bám khớp dữ liệu đã lưu.
    const localBox = (object: THREE.Object3D): THREE.Box3 => {
      const box = new THREE.Box3().setFromObject(object)
      const parent = object.parent
      if (parent && !box.isEmpty()) box.translate(parent.position.clone().negate())
      return box
    }

    const neighborBoxes = (excludeItemId?: string): Aabb[] => {
      const out: Aabb[] = []
      for (const [id, object] of rt.itemObjects) {
        if (id === excludeItemId) continue
        // Item ở lớp đang ẩn không được dùng làm mốc bám.
        if (!object.parent?.visible) continue
        const box = localBox(object)
        if (box.isEmpty()) continue
        out.push({
          min: [box.min.x, box.min.y, box.min.z],
          max: [box.max.x, box.max.y, box.max.z],
        })
      }
      return out
    }

    /** Kích thước gốc của asset [rộng, cao, sâu] — dùng cho ghost + snap. */
    const assetBaseSize = (assetId: string): Vec3 => {
      const def = assetByIdRef.current.get(assetId)
      if (def?.primitive) return def.primitive.size
      const template = rt.templates.get(assetId)
      if (template) {
        const box = new THREE.Box3().setFromObject(template)
        if (!box.isEmpty()) {
          const size = box.getSize(new THREE.Vector3())
          return [size.x, size.y, size.z]
        }
      }
      return [1, 1, 1]
    }

    const applySnap = (position: Vec3, assetId: string | null, onSurface: boolean): Vec3 => {
      const settings = liveRef.current.snap
      if (!assetId || !settings || (!settings.grid && !settings.edge)) return position
      return snapPosition({
        proposed: position,
        size: assetBaseSize(assetId),
        neighbors: neighborBoxes(),
        // Ghim lên bề mặt: giữ đúng điểm chạm theo Y (chỉ bám lưới/cạnh trên X/Z).
        settings: onSurface ? { ...settings, edge: false } : settings,
        axes: onSurface ? 'xz' : 'xyz',
      })
    }

    /**
     * Kéo gizmo ở chế độ di chuyển: bám lưới/cạnh ngay khi kéo (giống UE/Unity).
     * TransformControls ghi `object.position` mỗi frame; ta chỉnh lại theo snap
     * trước khi `mouseUp` đọc giá trị để lưu.
     */
    const onGizmoChange = () => {
      if (!gizmo.dragging || gizmo.mode !== 'translate') return
      const object = gizmo.object
      const itemId = object?.userData.itemId as string | undefined
      if (!object || !itemId) return
      const settings = liveRef.current.snap
      if (!settings || (!settings.grid && !settings.edge)) return
      const box = new THREE.Box3().setFromObject(object)
      if (box.isEmpty()) return
      const size = box.getSize(new THREE.Vector3())
      const next = snapPosition({
        proposed: [object.position.x, object.position.y, object.position.z],
        size: [size.x, size.y, size.z],
        neighbors: neighborBoxes(itemId),
        settings,
        axes: 'xyz',
      })
      object.position.set(next[0], next[1], next[2])
    }
    gizmo.addEventListener('objectChange', onGizmoChange)

    /** Điểm đặt + hướng xoay mong muốn theo chế độ đặt hiện tại. */
    const placementAt = (
      clientX: number,
      clientY: number,
      assetId: string | null,
    ): { position: Vec3; rotation: Vec3 } | null => {
      const mode = liveRef.current.placeMode
      const ndc = toNdc(clientX, clientY)
      rt.raycaster.setFromCamera(ndc, camera)

      if (mode === 'surface') {
        const hits = rt.raycaster.intersectObjects(rt.root.children, true)
        const hit = hits.find((h) => itemIdAt(h.object) !== null)
        if (hit) {
          const normal = hit.face
            ? hit.face.normal
                .clone()
                .applyMatrix3(new THREE.Matrix3().getNormalMatrix(hit.object.matrixWorld))
                .normalize()
            : UP.clone()
          const rotation: Vec3 = liveRef.current.alignToSurface
            ? (() => {
                const q = new THREE.Quaternion().setFromUnitVectors(UP, normal)
                const e = new THREE.Euler().setFromQuaternion(q, 'XYZ')
                return [e.x, e.y, e.z] as Vec3
              })()
            : [0, 0, 0]
          return {
            position: applySnap([hit.point.x, hit.point.y, hit.point.z], assetId, true),
            rotation,
          }
        }
        // Không chạm mesh nào → rơi về mặt đất để người dùng vẫn đặt được.
      }

      const groundHits = rt.raycaster.intersectObject(rt.ground, false)
      if (groundHits.length) {
        const p = groundHits[0].point
        return { position: applySnap([p.x, 0, p.z], assetId, false), rotation: [0, 0, 0] }
      }
      // Ngoài mặt phẳng nền → giao với mặt phẳng Y=0 để vẫn có điểm hợp lý.
      const plane = new THREE.Plane(UP.clone(), 0)
      const point = new THREE.Vector3()
      if (rt.raycaster.ray.intersectPlane(plane, point)) {
        return {
          position: applySnap([point.x, 0, point.z], assetId, false),
          rotation: [0, 0, 0],
        }
      }
      return null
    }

    const showGhost = (clientX: number, clientY: number) => {
      const assetId = liveRef.current.pendingAssetId
      if (!assetId) {
        ghost.visible = false
        return
      }
      const placement = placementAt(clientX, clientY, assetId)
      if (!placement) {
        ghost.visible = false
        return
      }
      const size = assetBaseSize(assetId)
      ghost.scale.set(size[0], size[1], size[2])
      ghost.position.set(
        placement.position[0],
        placement.position[1] + size[1] / 2,
        placement.position[2],
      )
      ghost.visible = true
    }

    // ── Chuột: chọn item hoặc đặt asset đang chờ ───────────────────────────
    let downX = 0
    let downY = 0
    const onPointerDown = (event: PointerEvent) => {
      downX = event.clientX
      downY = event.clientY
      // Shift + kéo = di chuyển khung nhìn, không cần đổi chế độ ở toolbar.
      applyPointerMode(controls, event.shiftKey || liveRef.current.panMode)
    }
    const onPointerUp = (event: PointerEvent) => {
      applyPointerMode(controls, liveRef.current.panMode)
      if (event.button !== 0) return
      if (Math.abs(event.clientX - downX) > 4 || Math.abs(event.clientY - downY) > 4) return
      if (gizmo.dragging) return
      // Chế độ chỉ xem: không đặt item, không gắn gizmo.
      if (liveRef.current.readOnly) return

      const pending = liveRef.current.pendingAssetId
      if (pending) {
        const placement = placementAt(event.clientX, event.clientY, pending)
        if (placement) liveRef.current.onPlace(pending, placement.position, placement.rotation)
        return
      }

      const ndc = toNdc(event.clientX, event.clientY)
      rt.raycaster.setFromCamera(ndc, camera)
      const hits = rt.raycaster.intersectObjects(rt.root.children, true)
      const hit = hits.find((h) => itemIdAt(h.object) !== null)
      const additive = event.ctrlKey || event.metaKey || event.shiftKey
      liveRef.current.onSelect(hit ? itemIdAt(hit.object) : null, additive)
    }
    const onPointerMove = (event: PointerEvent) => {
      if (liveRef.current.pendingAssetId) showGhost(event.clientX, event.clientY)
    }

    // ── Kéo asset từ thư viện (HTML5 drag & drop) ──────────────────────────
    const onDragOver = (event: DragEvent) => {
      event.preventDefault()
      if (liveRef.current.readOnly) return
      const assetId = draggingRef.current
      if (!assetId) return
      const placement = placementAt(event.clientX, event.clientY, assetId)
      if (!placement) {
        ghost.visible = false
        return
      }
      const size = assetBaseSize(assetId)
      ghost.scale.set(size[0], size[1], size[2])
      ghost.position.set(
        placement.position[0],
        placement.position[1] + size[1] / 2,
        placement.position[2],
      )
      ghost.visible = true
    }
    const onDragLeave = () => {
      ghost.visible = false
    }
    const onDrop = (event: DragEvent) => {
      event.preventDefault()
      ghost.visible = false
      if (liveRef.current.readOnly) return
      const assetId =
        event.dataTransfer?.getData('text/plain') || draggingRef.current || ''
      if (!assetId) return
      const placement = placementAt(event.clientX, event.clientY, assetId)
      if (placement) liveRef.current.onPlace(assetId, placement.position, placement.rotation)
    }

    const canvas = renderer.domElement
    // Nhấp đúp: đưa tâm xoay tới điểm vừa bấm (nhìn gần chỗ khuất mà vẫn xoay quanh đó).
    const onDoubleClick = (event: MouseEvent) => {
      if (event.button !== 0) return
      const ndc = toNdc(event.clientX, event.clientY)
      rt.raycaster.setFromCamera(ndc, camera)
      const hits = rt.raycaster.intersectObjects([...rt.root.children, ground], true)
      const hit = hits[0]
      if (!hit) return
      const offset = camera.position.clone().sub(controls.target)
      controls.target.copy(hit.point)
      camera.position.copy(hit.point).add(offset)
      controls.update()
    }
    canvas.addEventListener('pointerdown', onPointerDown)
    canvas.addEventListener('pointerup', onPointerUp)
    canvas.addEventListener('pointermove', onPointerMove)
    canvas.addEventListener('dblclick', onDoubleClick)
    host.addEventListener('dragover', onDragOver)
    host.addEventListener('dragleave', onDragLeave)
    host.addEventListener('drop', onDrop)

    rt.dispose = () => {
      observer.disconnect()
      renderer.setAnimationLoop(null)
      canvas.removeEventListener('pointerdown', onPointerDown)
      canvas.removeEventListener('pointerup', onPointerUp)
      canvas.removeEventListener('pointermove', onPointerMove)
      canvas.removeEventListener('dblclick', onDoubleClick)
      host.removeEventListener('dragover', onDragOver)
      host.removeEventListener('dragleave', onDragLeave)
      host.removeEventListener('drop', onDrop)
      gizmo.removeEventListener('mouseDown', onGizmoDown)
      gizmo.removeEventListener('mouseUp', onGizmoUp)
      gizmo.removeEventListener('objectChange', onGizmoChange)
      gizmo.detach()
      // three r169: TransformControls kế thừa `Controls` nên `dispose()` của nó
      // gọi `this.traverse` (chỉ có trên helper) → TypeError. Tự giải phóng
      // helper thay vì gọi dispose().
      gizmo.disconnect()
      const helper = gizmo.getHelper()
      helper.traverse((child) => {
        const mesh = child as THREE.Mesh
        mesh.geometry?.dispose?.()
        const mats = mesh.material
          ? Array.isArray(mesh.material)
            ? mesh.material
            : [mesh.material]
          : []
        for (const m of mats) m.dispose()
      })
      scene3.remove(helper)
      controls.dispose()
      for (const object of rt.itemObjects.values()) disposeItemObject(object)
      for (const template of rt.templates.values()) {
        template.traverse((child) => {
          const mesh = child as THREE.Mesh
          if (mesh.isMesh) {
            mesh.geometry?.dispose()
            const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
            for (const m of mats) {
              const map = (m as THREE.Material & { map?: THREE.Texture | null }).map
              map?.dispose()
              m.dispose()
            }
          }
        })
      }
      for (const material of rt.materials.values()) material.dispose()
      ground.geometry.dispose()
      ;(ground.material as THREE.Material).dispose()
      grid.geometry.dispose()
      ;(grid.material as THREE.Material).dispose()
      ghost.geometry.dispose()
      ;(ghost.material as THREE.Material).dispose()
      for (const helper of rt.selections) {
        rt.scene3.remove(helper)
        helper.geometry.dispose()
        ;(helper.material as THREE.Material).dispose()
      }
      rt.selections = []
      renderer.dispose()
      if (canvas.parentElement === host) host.removeChild(canvas)
    }

    setStatus('ready')
    return () => {
      rt.dispose()
      rtRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chỉ dựng một lần
  }, [])

  // Tham chiếu mới nhất của dữ liệu mà handler cần (không gây dựng lại scene).

  // ── 2. Đồng bộ cấu trúc: layer group + item object ───────────────────────
  useEffect(() => {
    const rt = rtRef.current
    if (!rt) return

    // Layer groups
    const layerIds = new Set(scene.layers.map((l) => l.id))
    for (const [id, group] of rt.layerGroups) {
      if (!layerIds.has(id)) {
        rt.root.remove(group)
        rt.layerGroups.delete(id)
      }
    }
    for (const layer of scene.layers) {
      let group = rt.layerGroups.get(layer.id)
      if (!group) {
        group = new THREE.Group()
        group.userData.layerId = layer.id
        rt.root.add(group)
        rt.layerGroups.set(layer.id, group)
      }
      group.visible = layer.visible
      group.position.set(0, layer.order * EXPLODE_STEP * explode, 0)
    }

    // Item objects
    const itemIds = new Set(scene.items.map((i) => i.id))
    for (const [id, object] of rt.itemObjects) {
      if (!itemIds.has(id)) {
        object.parent?.remove(object)
        disposeItemObject(object)
        rt.itemObjects.delete(id)
      }
    }

    for (const item of scene.items) {
      let object = rt.itemObjects.get(item.id)
      if (!object) {
        const def = assetById.get(item.assetId)
        if (!def) continue // asset không còn trong catalog → bỏ qua, giữ dữ liệu
        object = new THREE.Group()
        object.userData.itemId = item.id
        if (def.source === 'DEMO_PRIMITIVE' && def.primitive) {
          let material = rt.materials.get(def.id)
          if (!material) {
            material = new THREE.MeshStandardMaterial({
              color: new THREE.Color(def.primitive.color),
              roughness: 0.75,
              metalness: 0.05,
            })
            rt.materials.set(def.id, material)
          }
          object.add(primitiveMesh(def, material))
          anchorBottom(object)
        } else if (def.source === 'GLB' && def.url) {
          const wrapper = object
          void loadTemplate(rt, def).then((template) => {
            // Item có thể đã bị xoá trong lúc chờ tải.
            if (rt.itemObjects.get(item.id) !== wrapper) return
            if (!template) {
              liveRef.current.onError?.('model')
              return
            }
            // 03/12/2026: `anchorBottom` phải chạy khi wrapper ở GỐC TOẠ ĐỘ. Trước đây model `.glb`
            // tải xong sau khi item đã có position/rotation/scale, nên bbox tính theo WORLD rồi trừ
            // vào position cục bộ của con → model bị lệch khỏi gốc wrapper (gizmo & khung chọn nằm
            // một chỗ, model nằm chỗ khác).
            const savedPosition = wrapper.position.clone()
            const savedRotation = wrapper.rotation.clone()
            const savedScale = wrapper.scale.clone()
            wrapper.position.set(0, 0, 0)
            wrapper.rotation.set(0, 0, 0)
            wrapper.scale.set(1, 1, 1)
            wrapper.updateMatrixWorld(true)
            wrapper.add(cloneSkeleton(template))
            anchorBottom(wrapper)
            wrapper.position.copy(savedPosition)
            wrapper.rotation.copy(savedRotation)
            wrapper.scale.copy(savedScale)
            wrapper.updateMatrixWorld(true)
          })
        }
        rt.itemObjects.set(item.id, object)
      }

      const group = rt.layerGroups.get(item.layerId)
      if (group && object.parent !== group) group.add(object)

      const dragging = rt.gizmo.dragging && rt.gizmo.object === object
      if (!dragging) {
        object.position.set(...item.position)
        object.rotation.set(...item.rotation)
        object.scale.set(...item.scale)
      }
    }
  }, [scene, assetById, explode])

  // ── 3. Chọn item: gắn/ tháo gizmo + khung chọn ───────────────────────────
  useEffect(() => {
    const rt = rtRef.current
    if (!rt) return

    // Dựng lại khung bao cho từng model đang chọn (số lượng nhỏ, không cần pool).
    for (const helper of rt.selections) {
      rt.scene3.remove(helper)
      helper.geometry.dispose()
      ;(helper.material as THREE.Material).dispose()
    }
    rt.selections = []

    for (const itemId of selectedItemIds) {
      const object = rt.itemObjects.get(itemId)
      if (!object) continue
      const item = scene.items.find((i) => i.id === itemId)
      const layer = scene.layers.find((l) => l.id === item?.layerId)
      const locked = item?.locked === true || layer?.locked === true
      const helper = new THREE.BoxHelper(object, locked ? 0xb45309 : 0x0a5c36)
      helper.visible = true
      rt.scene3.add(helper)
      rt.selections.push(helper)
    }

    // Gizmo chỉ gắn khi chọn đúng 1 model đang sửa được (lớp + model không khoá).
    const singleId = selectedItemIds.length === 1 ? selectedItemIds[0] : null
    const single = singleId ? rt.itemObjects.get(singleId) : undefined
    const singleItem = singleId ? scene.items.find((i) => i.id === singleId) : undefined
    const singleLayer = singleItem
      ? scene.layers.find((l) => l.id === singleItem.layerId)
      : undefined
    const editable =
      !readOnly &&
      Boolean(single) &&
      singleItem?.locked !== true &&
      singleLayer?.locked !== true &&
      singleLayer?.visible !== false

    if (single && editable) rt.gizmo.attach(single)
    else rt.gizmo.detach()
  }, [selectedItemIds, scene, readOnly])

  // ── 4. Chế độ gizmo ──────────────────────────────────────────────────────
  useEffect(() => {
    const rt = rtRef.current
    if (!rt) return
    rt.gizmo.setMode(transformMode)
  }, [transformMode])

  // ── 5. Ghost biến mất khi hết asset chờ đặt ──────────────────────────────
  useEffect(() => {
    const rt = rtRef.current
    if (!rt) return
    rt.ghost.visible = false
  }, [pendingAssetId, draggingAssetId, placeMode])

  // ── 6. API xuất file (GLB) + điều khiển camera ──────────────────────────
  useEffect(() => {
    if (!exportRef) return
    exportRef.current = {
      resetView: () => {
        const rt = rtRef.current
        if (!rt) return
        rt.camera.position.copy(DEFAULT_CAMERA)
        rt.controls.target.copy(DEFAULT_TARGET)
        rt.controls.update()
      },
      exportGlb: async () => {
        const rt = rtRef.current
        if (!rt) throw new Error('BUILDER_NOT_READY')
        const { GLTFExporter } = await import(
          'three/examples/jsm/exporters/GLTFExporter.js'
        )
        // Tách lớp là hiệu ứng hiển thị: xuất ở vị trí gốc của từng lớp rồi trả offset lại.
        const groups = [...rt.layerGroups.values()]
        const offsets = groups.map((group) => group.position.y)
        for (const group of groups) group.position.y = 0
        rt.root.updateMatrixWorld(true)
        try {
          const exported = await new GLTFExporter().parseAsync(rt.root, {
            binary: true,
            onlyVisible: true,
          })
          if (!(exported instanceof ArrayBuffer)) throw new Error('GLB_EXPORT_FAILED')
          return new Blob([exported], { type: 'model/gltf-binary' })
        } finally {
          groups.forEach((group, index) => {
            group.position.y = offsets[index] ?? 0
          })
          rt.root.updateMatrixWorld(true)
        }
      },
    }
    return () => {
      exportRef.current = null
    }
  }, [exportRef])

  // Đổi chế độ camera từ toolbar: chuột trái xoay ↔ di chuyển.
  useEffect(() => {
    const rt = rtRef.current
    if (!rt) return
    applyPointerMode(rt.controls, panMode)
  }, [panMode, status])

  return (
    <div
      ref={hostRef}
      role="application"
      aria-label="3D builder canvas"
      className={cn('relative h-full w-full overflow-hidden rounded-card bg-[#f4f6f6]', className)}
      data-testid="builder-canvas"
    >
      {status === 'error' && (
        <div className="absolute inset-0 grid place-items-center p-6 text-center text-sm text-muted-foreground">
          Trình duyệt không khởi tạo được WebGL — không thể mở trình dựng 3D.
        </div>
      )}
    </div>
  )
}

/** Nạp & cache model GLB theo assetId (nhiều item dùng chung một model). */
function loadTemplate(
  rt: Runtime,
  def: AssetDefinition,
): Promise<THREE.Object3D | null> {
  const cached = rt.templates.get(def.id)
  if (cached) return Promise.resolve(cached)
  const loading = rt.templateLoads.get(def.id)
  if (loading) return loading
  const url = def.url
  if (!url) return Promise.resolve(null)

  const request = (async (): Promise<THREE.Object3D | null> => {
    try {
      // 03/12/2026: mẫu từ catalog tải qua gateway (`/api/v1/files/{id}/content`) để không phụ thuộc
      // CORS của bucket; GLTFLoader.load(url) không gửi được Bearer nên phải fetch bytes rồi parse.
      const gltf = def.fileId
        ? await new GLTFLoader().parseAsync(await fetchFileContent(def.fileId), '')
        : await new GLTFLoader().loadAsync(url)
      // 03/12/2026: chuẩn hoá model về KÍCH THƯỚC THẬT khai báo trong catalog (mét), để file .glb
      // xuất theo đơn vị khác (cm, inch, scale 0.01…) vẫn dựng đúng. Không khai báo → giữ nguyên file.
      if (def.realSize) {
        const box = new THREE.Box3().setFromObject(gltf.scene)
        if (!box.isEmpty()) {
          const native = box.getSize(new THREE.Vector3())
          const factor = (axis: number, target: number) =>
            axis > 0.0001 && target > 0 ? target / axis : 1
          gltf.scene.scale.set(
            factor(native.x, def.realSize[0]),
            factor(native.y, def.realSize[1]),
            factor(native.z, def.realSize[2]),
          )
          gltf.scene.updateMatrixWorld(true)
        }
      }
      // Clone đầu tiên để anchor không làm lệch template gốc.
      rt.templates.set(def.id, gltf.scene)
      return gltf.scene
    } catch {
      return null
    }
  })()

  rt.templateLoads.set(def.id, request)
  void request.then(() => {
    if (rt.templateLoads.get(def.id) === request) rt.templateLoads.delete(def.id)
  })
  return request
}
