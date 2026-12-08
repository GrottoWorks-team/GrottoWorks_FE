import { api } from '@/lib/api'
import { putFileObject } from '@/lib/fileUpload'
import type {
  CreateUploadRequestDto,
  UploadRequestDto,
  CompleteUploadRequestDto,
  FileReferenceDto,
  FileDownloadDto,
  FilePurpose,
} from '@/types'

export const fileKeys = {
  all: ['files'] as const,
  detail: (id: string) => ['files', id] as const,
  downloadUrl: (id: string) => ['files', id, 'download-url'] as const,
}

export async function computeFileChecksum(file: File | Blob): Promise<string | undefined> {
  if (typeof crypto === 'undefined' || !crypto.subtle) return undefined
  try {
    const buffer = await file.arrayBuffer()
    const hashBuffer = await crypto.subtle.digest('SHA-256', buffer)
    const hashArray = Array.from(new Uint8Array(hashBuffer))
    return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('')
  } catch {
    return undefined
  }
}

/** Bước 1: Yêu cầu tạo presigned upload URL (POST /api/v1/files/upload-requests) */
export async function createUploadRequest(
  payload: CreateUploadRequestDto,
): Promise<UploadRequestDto> {
  return api<UploadRequestDto>('/api/v1/files/upload-requests', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

/** Bước 2: Tải file trực tiếp lên S3/MinIO (không qua gateway, không kèm Authorization) */
export async function uploadToStorage(
  uploadUrl: string,
  file: File | Blob,
  method: string = 'PUT',
  headers?: Record<string, string>,
): Promise<Response> {
  const requestHeaders: Record<string, string> = {
    'Content-Type': file.type || 'application/octet-stream',
    ...(headers ?? {}),
  }

  const response = await fetch(uploadUrl, {
    method,
    headers: requestHeaders,
    body: file,
  })

  if (!response.ok) {
    throw new Error(`Tải file lên bộ lưu trữ thất bại: HTTP ${response.status} ${response.statusText}`)
  }

  return response
}

/** Bước 3: Xác nhận hoàn tất upload (POST /api/v1/files/{fileId}/complete) */
export async function completeUpload(
  fileId: string,
  payload?: CompleteUploadRequestDto,
): Promise<FileReferenceDto> {
  return api<FileReferenceDto>(`/api/v1/files/${fileId}/complete`, {
    method: 'POST',
    body: JSON.stringify(payload ?? {}),
  })
}

/** Lấy thông tin file (GET /api/v1/files/{fileId}) */
export async function getFile(fileId: string): Promise<FileReferenceDto> {
  return api<FileReferenceDto>(`/api/v1/files/${fileId}`)
}

/** Lấy URL tải xuống presigned (GET /api/v1/files/{fileId}/download-url) */
export async function getFileDownloadUrl(fileId: string): Promise<FileDownloadDto> {
  return api<FileDownloadDto>(`/api/v1/files/${fileId}/download-url`)
}

/**
 * 03/12/2026: đường dẫn nội dung file qua gateway (`GET /api/v1/files/{id}/content`).
 * Dùng cho `<img src>` (ảnh trong suốt nên không cần Bearer) hoặc kèm Bearer header.
 */
export function fileContentPath(fileId: string): string {
  return `/api/v1/files/${fileId}/content`
}

const pendingFileContent = new Map<string, Promise<ArrayBuffer>>()
const cachedFileContent = new Map<string, ArrayBuffer>()
const MAX_ACTIVE_FILE_CONTENT_DOWNLOADS = 3
const MAX_CACHED_FILE_CONTENT_BYTES = 32 * 1024 * 1024
let activeFileContentDownloads = 0
let cachedFileContentBytes = 0
const queuedFileContentDownloads: Array<() => void> = []

function downloadFileContent(fileId: string, token: string | null): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    const start = () => {
      activeFileContentDownloads += 1
      void (async () => {
        try {
          const res = await fetch(fileContentPath(fileId), {
            headers: token ? { Authorization: `Bearer ${token}` } : {},
          })
          if (!res.ok) {
            throw new Error(`Không tải được nội dung tệp: HTTP ${res.status} ${res.statusText}`)
          }
          resolve(await res.arrayBuffer())
        } catch (error) {
          reject(error)
        } finally {
          activeFileContentDownloads -= 1
          queuedFileContentDownloads.shift()?.()
        }
      })()
    }

    if (activeFileContentDownloads < MAX_ACTIVE_FILE_CONTENT_DOWNLOADS) start()
    else queuedFileContentDownloads.push(start)
  })
}

function cacheFileContent(key: string, content: ArrayBuffer): void {
  if (content.byteLength > MAX_CACHED_FILE_CONTENT_BYTES) return

  while (cachedFileContentBytes + content.byteLength > MAX_CACHED_FILE_CONTENT_BYTES) {
    const oldestKey = cachedFileContent.keys().next().value
    if (oldestKey === undefined) break
    const oldestContent = cachedFileContent.get(oldestKey)
    if (oldestContent) cachedFileContentBytes -= oldestContent.byteLength
    cachedFileContent.delete(oldestKey)
  }

  cachedFileContent.set(key, content)
  cachedFileContentBytes += content.byteLength
}

/**
 * 03/12/2026: tải NHỊ PHÂN file qua gateway (có Bearer) thay vì presigned URL của bucket.
 * Lý do: bucket R2/MinIO chỉ trả `Access-Control-Allow-Origin` khi được cấu hình CORS →
 * `fetch()` model `.glb` từ trình duyệt bị chặn dù URL presigned còn hiệu lực.
 */
export function fetchFileContent(fileId: string): Promise<ArrayBuffer> {
  const token = localStorage.getItem('grotto-token')
  const requestKey = `${token ?? ''}\u0000${fileId}`
  const cached = cachedFileContent.get(requestKey)
  if (cached) {
    cachedFileContent.delete(requestKey)
    cachedFileContent.set(requestKey, cached)
    return Promise.resolve(cached)
  }
  const pending = pendingFileContent.get(requestKey)
  if (pending) return pending

  const request = downloadFileContent(fileId, token)

  pendingFileContent.set(requestKey, request)
  void request.then(
    (content) => {
      if (pendingFileContent.get(requestKey) === request) pendingFileContent.delete(requestKey)
      cacheFileContent(requestKey, content)
    },
    () => {
      if (pendingFileContent.get(requestKey) === request) pendingFileContent.delete(requestKey)
    },
  )
  return request
}

/** Xoá file chưa gán vào nghiệp vụ (DELETE /api/v1/files/{fileId}) */
export async function deleteFile(fileId: string): Promise<void> {
  await api(`/api/v1/files/${fileId}`, { method: 'DELETE' })
}

export interface UploadedFileResult {
  fileId: string
  fileName: string
  contentType: string
  sizeBytes: number
  downloadUrl?: string
}

/**
 * Luồng tải file hoàn chỉnh:
 * 1. POST /files/upload-requests
 * 2. PUT uploadUrl (S3/MinIO)
 * 3. POST /files/{id}/complete
 * 4. GET /files/{id}/download-url
 */
export async function uploadFileViaGateway(file: File, purpose: FilePurpose): Promise<UploadedFileResult> {
  const upload = await createUploadRequest({
    fileName: file.name,
    contentType: file.type || 'application/octet-stream',
    sizeBytes: file.size,
    purpose,
  })
  const completed = await api<FileReferenceDto>(`/api/v1/files/${upload.fileId}/proxy-upload`, {
    method: 'PUT',
    headers: { 'Content-Type': file.type || 'application/octet-stream' },
    body: file,
  })
  return {
    fileId: completed.id,
    fileName: completed.fileName,
    contentType: completed.contentType,
    sizeBytes: completed.sizeBytes,
  }
}

export async function uploadFile(
  file: File,
  purpose: FilePurpose = 'Other',
): Promise<UploadedFileResult> {
  const checksum = await computeFileChecksum(file)

  const uploadReq = await createUploadRequest({
    fileName: file.name,
    contentType: file.type || 'application/octet-stream',
    sizeBytes: file.size,
    purpose,
    checksum: checksum ?? null,
  })

  // 26/11/2026: nếu presigned PUT bị CORS chặn (bucket R2 chưa có CORS cho origin này) thì
  // chuyển sang proxy-upload qua gateway; BE trả luôn FileReferenceDto đã hoàn tất — KHÔNG gọi
  // thêm `GET /files/{id}` (endpoint này không tồn tại → 405).
  const { transport, completed: proxied } = await putFileObject(file, uploadReq)
  const completed =
    transport === 'direct'
      ? await completeUpload(uploadReq.fileId, { checksum: checksum ?? null })
      : (proxied ?? (await getFile(uploadReq.fileId)))

  let downloadUrl: string | undefined
  try {
    const download = await getFileDownloadUrl(uploadReq.fileId)
    downloadUrl = download.downloadUrl
  } catch {
    // Không bắt buộc phải có download URL ngay nếu chưa cần
  }

  return {
    fileId: completed.id || uploadReq.fileId,
    fileName: completed.fileName || file.name,
    contentType: completed.contentType ?? file.type,
    sizeBytes: completed.sizeBytes ?? file.size,
    downloadUrl,
  }
}
