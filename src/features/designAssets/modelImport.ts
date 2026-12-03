// 03/12/2026: nhập model từ nguồn ngoài cho catalog 3D.
//
// Hệ thống CHỈ lưu và render đúng một định dạng `.glb` (1 loader cho web + mobile, file service
// kiểm tra magic `glTF`, bundle texture nhúng nên không cần tải thêm file). Vì vậy form ADMIN
// nhận thêm `.obj` (+ `.mtl` + texture rời) rồi CHUYỂN NGAY trong trình duyệt sang `.glb` trước
// khi upload — BE/DB/API không đổi, người dùng vẫn upload được model tải từ Sketchfab/Poly…
//
// Quy ước khi nhập (khớp với cách trình dựng nạp model):
// • Gốc toạ độ = tâm đáy của model, trục Y hướng lên (Y-up như glTF).
// • Không nén Draco/Meshopt/KTX2 — loader hiện tại không có decoder, file nén sẽ không mở được.
// • Kích thước thật (mét) vẫn do người dùng khai ở form; `suggestedSize` chỉ để gợi ý.
import * as THREE from 'three'
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js'
import { MTLLoader } from 'three/examples/jsm/loaders/MTLLoader.js'
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js'

/** Giới hạn file `.obj` nguồn (text thô rất nặng; parse + export còn phình thêm trong RAM). */
export const OBJ_SOURCE_MAX_BYTES = 40 * 1024 * 1024
/** Giới hạn của file service cho `purpose=DesignAsset`. */
export const GLB_MAX_BYTES = 100 * 1024 * 1024
/** Ngưỡng app tình nguyện viên tải được (nhúng `data:` URL trong WebView). */
export const GLB_HEAVY_BYTES = 12 * 1024 * 1024

export type ModelImportErrorCode =
  | 'MODEL_FILE_MISSING'
  | 'MODEL_GLB_INVALID'
  | 'OBJ_TOO_LARGE'
  | 'OBJ_CONVERT_FAILED'
  | 'MODEL_TOO_LARGE'

/** Lỗi có mã để trang gọi `t('designAssets.<mã>')` thay vì hiển thị tiếng Anh của thư viện. */
export class ModelImportError extends Error {
  constructor(
    readonly code: ModelImportErrorCode,
    readonly detail?: string,
  ) {
    super(detail ? `${code}: ${detail}` : code)
    this.name = 'ModelImportError'
  }
}

export type ModelWarning =
  | { code: 'OBJ_MISSING_TEXTURE'; names: string[] }
  | { code: 'MODEL_HEAVY'; mb: string }

export interface ModelFileSet {
  /** File `.glb` đã đúng định dạng — dùng trực tiếp. */
  glb: File | null
  obj: File | null
  mtl: File | null
  textures: File[]
  /** File chọn kèm nhưng không dùng được (ví dụ `.fbx`, `.blend`). */
  ignored: string[]
}

export interface PreparedModel {
  /** File `.glb` để upload (chính file gốc, hoặc kết quả chuyển từ `.obj`). */
  file: File
  convertedFromObj: boolean
  warnings: ModelWarning[]
  /** Kích thước bao model (mét theo đơn vị file) — chỉ để gợi ý, người dùng sửa lại. */
  suggestedSize: [number, number, number] | null
}

const TEXTURE_EXT = /\.(png|jpe?g|webp|bmp|gif|tga)$/i

/** Phân loại file người dùng chọn (không đọc nội dung). */
export function classifyModelFiles(files: readonly File[]): ModelFileSet {
  const set: ModelFileSet = { glb: null, obj: null, mtl: null, textures: [], ignored: [] }
  for (const file of files) {
    const name = file.name.toLowerCase()
    if (name.endsWith('.glb')) set.glb ??= file
    else if (name.endsWith('.obj')) set.obj ??= file
    else if (name.endsWith('.mtl')) set.mtl ??= file
    else if (TEXTURE_EXT.test(name) || file.type.startsWith('image/')) set.textures.push(file)
    else set.ignored.push(file.name)
  }
  return set
}

/**
 * Chuẩn hoá danh sách file đã chọn thành đúng một `.glb` sẵn sàng upload.
 * `.glb` → giữ nguyên; `.obj` (+ `.mtl`, texture) → parse bằng three.js rồi xuất `.glb` nhúng texture.
 */
export async function prepareModelFile(files: readonly File[]): Promise<PreparedModel> {
  const set = classifyModelFiles(files)
  const warnings: ModelWarning[] = []

  if (set.glb) {
    if (set.glb.size > GLB_MAX_BYTES) throw new ModelImportError('MODEL_TOO_LARGE')
    addHeavyWarning(warnings, set.glb.size)
    return { file: set.glb, convertedFromObj: false, warnings, suggestedSize: null }
  }

  if (!set.obj) {
    throw new ModelImportError('MODEL_FILE_MISSING', set.ignored.join(', ') || undefined)
  }

  if (set.obj.size > OBJ_SOURCE_MAX_BYTES) throw new ModelImportError('OBJ_TOO_LARGE')

  const { buffer, suggestedSize, missingTextures } = await convertObjToGlb(set)
  if (buffer.byteLength > GLB_MAX_BYTES) throw new ModelImportError('MODEL_TOO_LARGE')

  if (missingTextures.length > 0) {
    warnings.push({ code: 'OBJ_MISSING_TEXTURE', names: missingTextures.slice(0, 4) })
  }
  const name = set.obj.name.replace(/\.obj$/i, '') || 'model'
  const file = new File([buffer], `${name}.glb`, { type: 'model/gltf-binary' })
  addHeavyWarning(warnings, file.size)
  return { file, convertedFromObj: true, warnings, suggestedSize }
}

function addHeavyWarning(warnings: ModelWarning[], sizeBytes: number): void {
  if (sizeBytes > GLB_HEAVY_BYTES) {
    warnings.push({ code: 'MODEL_HEAVY', mb: (sizeBytes / (1024 * 1024)).toFixed(1) })
  }
}

async function convertObjToGlb(
  set: ModelFileSet,
): Promise<{
  buffer: ArrayBuffer
  suggestedSize: [number, number, number] | null
  missingTextures: string[]
}> {
  const objectUrls: string[] = []
  const textureByFileName = new Map<string, string>()
  for (const texture of set.textures) {
    const url = URL.createObjectURL(texture)
    objectUrls.push(url)
    textureByFileName.set(texture.name.toLowerCase(), url)
  }

  const missingTextures = new Set<string>()
  const manager = new THREE.LoadingManager()
  // `.mtl` tham chiếu texture theo tên file tương đối → map sang blob URL của file người dùng chọn.
  manager.setURLModifier((url) => {
    if (/^(https?:|data:|blob:)/i.test(url)) return url
    const fileName = decodeURIComponent(url.split(/[/\\]/).pop() ?? '').toLowerCase()
    const mapped = textureByFileName.get(fileName)
    if (mapped) return mapped
    missingTextures.add(fileName)
    return url
  })

  try {
    let materials: ReturnType<MTLLoader['parse']> | null = null
    if (set.mtl) {
      const texturesLoaded = new Promise<void>((resolve) => {
        manager.onLoad = () => resolve()
        manager.onError = () => resolve()
        // Không có texture nào thì `onLoad` không bắn → chặn trần để không treo form.
        setTimeout(resolve, 8000)
      })
      const mtlLoader = new MTLLoader(manager)
      mtlLoader.setResourcePath('')
      materials = mtlLoader.parse(await set.mtl.text(), '')
      materials.preload()
      await texturesLoaded
    }

    const objLoader = new OBJLoader(manager)
    if (materials) objLoader.setMaterials(materials)
    const root = objLoader.parse(await set.obj!.text())

    applyFallbackMaterials(root)
    const suggestedSize = anchorImportedObject(root)
    const buffer = await exportGlb(root)
    disposeTree(root)
    return { buffer, suggestedSize, missingTextures: [...missingTextures] }
  } catch (error) {
    if (error instanceof ModelImportError) throw error
    throw new ModelImportError('OBJ_CONVERT_FAILED', error instanceof Error ? error.message : undefined)
  } finally {
    for (const url of objectUrls) URL.revokeObjectURL(url)
  }
}

/** OBJ không có material (hoặc `.mtl` thiếu) → gán màu xám trung tính để model vẫn nhìn thấy. */
function applyFallbackMaterials(root: THREE.Object3D): void {
  root.traverse((node) => {
    const mesh = node as THREE.Mesh
    if (!mesh.isMesh) return
    if (!mesh.geometry.attributes.normal) mesh.geometry.computeVertexNormals()
    const material = mesh.material as THREE.Material | THREE.Material[] | undefined
    if (!material || (Array.isArray(material) && material.length === 0)) {
      mesh.material = new THREE.MeshStandardMaterial({ color: 0x9aa5b1, metalness: 0, roughness: 0.85 })
    }
  })
}

/**
 * Đưa model về quy ước của hệ thống: tâm đáy tại gốc toạ độ (Y-up).
 * Trả về kích thước bao để gợi ý điền form (đơn vị theo file — người dùng sửa thành mét thật).
 */
function anchorImportedObject(root: THREE.Object3D): [number, number, number] | null {
  root.updateMatrixWorld(true)
  const box = new THREE.Box3().setFromObject(root)
  if (box.isEmpty()) return null
  const size = box.getSize(new THREE.Vector3())
  const center = box.getCenter(new THREE.Vector3())
  root.position.set(-center.x, -box.min.y, -center.z)
  root.updateMatrixWorld(true)
  return [round3(size.x), round3(size.y), round3(size.z)]
}

function round3(value: number): number {
  return Math.round(value * 1000) / 1000
}

async function exportGlb(root: THREE.Object3D): Promise<ArrayBuffer> {
  const exporter = new GLTFExporter()
  const result = await exporter.parseAsync(root, { binary: true, onlyVisible: true })
  if (!(result instanceof ArrayBuffer)) {
    throw new ModelImportError('OBJ_CONVERT_FAILED', 'binary export expected')
  }
  return result
}

function disposeTree(root: THREE.Object3D): void {
  root.traverse((node) => {
    const mesh = node as THREE.Mesh
    if (!mesh.isMesh) return
    mesh.geometry.dispose()
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
    for (const material of materials) {
      for (const value of Object.values(material ?? {})) {
        if (value instanceof THREE.Texture) value.dispose()
      }
      material?.dispose()
    }
  })
}
