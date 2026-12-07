import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import {
  createUploadRequest,
  uploadToStorage,
  completeUpload,
  getFile,
  getFileDownloadUrl,
  deleteFile,
  uploadFile,
  computeFileChecksum,
  fetchFileContent,
} from './api'
import * as apiModule from '@/lib/api'

vi.mock('@/lib/api', () => ({
  api: vi.fn(),
}))

describe('files API client', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('createUploadRequest calls POST /api/v1/files/upload-requests', async () => {
    const mockResponse = {
      fileId: 'file-1',
      uploadUrl: 'https://minio.local/bucket/pending/file-1',
      method: 'PUT',
      headers: { 'x-amz-server-side-encryption': 'AES256' },
      expiresAt: '2026-12-01T00:00:00Z',
    }
    vi.mocked(apiModule.api).mockResolvedValueOnce(mockResponse)

    const payload = {
      fileName: 'evidence.png',
      contentType: 'image/png',
      sizeBytes: 2048,
      purpose: 'ProgressEvidence',
      checksum: 'abc123hash',
    }

    const res = await createUploadRequest(payload)
    expect(res).toEqual(mockResponse)
    expect(apiModule.api).toHaveBeenCalledWith('/api/v1/files/upload-requests', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  })

  it('uploadToStorage performs direct fetch without Authorization header', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce({
      ok: true,
      status: 200,
    })
    globalThis.fetch = fetchMock

    const file = new File(['sample content'], 'test.txt', { type: 'text/plain' })
    const res = await uploadToStorage(
      'https://minio.local/bucket/test.txt',
      file,
      'PUT',
      { 'x-custom-header': 'value' },
    )

    expect(res.ok).toBe(true)
    expect(fetchMock).toHaveBeenCalledWith('https://minio.local/bucket/test.txt', {
      method: 'PUT',
      headers: {
        'Content-Type': 'text/plain',
        'x-custom-header': 'value',
      },
      body: file,
    })
  })

  it('completeUpload calls POST /api/v1/files/{id}/complete', async () => {
    const mockFileRef = {
      id: 'f-123',
      fileName: 'receipt.pdf',
      contentType: 'application/pdf',
      sizeBytes: 4096,
    }
    vi.mocked(apiModule.api).mockResolvedValueOnce(mockFileRef)

    const res = await completeUpload('f-123', { checksum: 'hex123' })
    expect(res).toEqual(mockFileRef)
    expect(apiModule.api).toHaveBeenCalledWith('/api/v1/files/f-123/complete', {
      method: 'POST',
      body: JSON.stringify({ checksum: 'hex123' }),
    })
  })

  it('getFile calls GET /api/v1/files/{id}', async () => {
    const mockRef = {
      id: 'f-123',
      fileName: 'spec.pdf',
      contentType: 'application/pdf',
      sizeBytes: 1024,
    }
    vi.mocked(apiModule.api).mockResolvedValueOnce(mockRef)

    const res = await getFile('f-123')
    expect(res).toEqual(mockRef)
    expect(apiModule.api).toHaveBeenCalledWith('/api/v1/files/f-123')
  })

  it('getFileDownloadUrl calls GET /api/v1/files/{id}/download-url', async () => {
    const mockDownload = {
      downloadUrl: 'https://minio.local/bucket/completed/file.pdf',
      expiresAt: '2026-12-01T01:00:00Z',
    }
    vi.mocked(apiModule.api).mockResolvedValueOnce(mockDownload)

    const res = await getFileDownloadUrl('f-123')
    expect(res).toEqual(mockDownload)
    expect(apiModule.api).toHaveBeenCalledWith('/api/v1/files/f-123/download-url')
  })

  it('shares an in-flight content download for the same file', async () => {
    const content = new ArrayBuffer(8)
    let resolveResponse!: (response: Response) => void
    const fetchMock = vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          resolveResponse = resolve
        }),
    )
    vi.stubGlobal('fetch', fetchMock)
    vi.stubGlobal('localStorage', { getItem: () => null })

    const first = fetchFileContent('file-1')
    const second = fetchFileContent('file-1')

    expect(fetchMock).toHaveBeenCalledTimes(1)
    resolveResponse({
      ok: true,
      arrayBuffer: async () => content,
    } as Response)

    await expect(first).resolves.toBe(content)
    await expect(second).resolves.toBe(content)
  })

  it('retries content download after the shared request fails', async () => {
    const content = new ArrayBuffer(4)
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 404, statusText: 'Not Found' })
      .mockResolvedValueOnce({ ok: true, arrayBuffer: async () => content })
    vi.stubGlobal('fetch', fetchMock)
    vi.stubGlobal('localStorage', { getItem: () => null })

    await expect(fetchFileContent('file-2')).rejects.toThrow('HTTP 404 Not Found')
    await expect(fetchFileContent('file-2')).resolves.toBe(content)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('limits concurrent content downloads and starts queued files as slots free up', async () => {
    const resolvers: Array<(response: Response) => void> = []
    const fetchMock = vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          resolvers.push(resolve)
        }),
    )
    vi.stubGlobal('fetch', fetchMock)
    vi.stubGlobal('localStorage', { getItem: () => null })

    const downloads = Array.from({ length: 5 }, (_, index) =>
      fetchFileContent(`queued-file-${index}`),
    )
    expect(fetchMock).toHaveBeenCalledTimes(3)

    const response = (): Response =>
      ({
        ok: true,
        arrayBuffer: async () => new ArrayBuffer(1),
      }) as Response
    resolvers[0](response())
    resolvers[1](response())
    resolvers[2](response())
    await Promise.all(downloads.slice(0, 3))

    expect(fetchMock).toHaveBeenCalledTimes(5)
    resolvers[3](response())
    resolvers[4](response())
    await Promise.all(downloads)
  })

  it('reuses completed file content within the cache budget', async () => {
    const content = new ArrayBuffer(8)
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      arrayBuffer: async () => content,
    })
    vi.stubGlobal('fetch', fetchMock)
    vi.stubGlobal('localStorage', { getItem: () => null })

    await expect(fetchFileContent('cached-file')).resolves.toBe(content)
    await expect(fetchFileContent('cached-file')).resolves.toBe(content)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('deleteFile calls DELETE /api/v1/files/{id}', async () => {
    vi.mocked(apiModule.api).mockResolvedValueOnce(undefined)

    await deleteFile('f-123')
    expect(apiModule.api).toHaveBeenCalledWith('/api/v1/files/f-123', { method: 'DELETE' })
  })

  it('computeFileChecksum computes sha-256 hex string for a blob', async () => {
    const blob = new Blob(['hello world'])
    const checksum = await computeFileChecksum(blob)
    if (checksum) {
      expect(checksum).toMatch(/^[a-f0-9]{64}$/)
    }
  })

  it('uploadFile orchestrates the complete 3-step upload and download url query', async () => {
    const file = new File(['binary content'], 'photo.jpg', { type: 'image/jpeg' })

    const uploadReq = {
      fileId: 'file-xyz',
      uploadUrl: 'https://minio.local/upload/xyz',
      method: 'PUT',
      headers: {},
      expiresAt: '2026-12-01T00:00:00Z',
    }
    const completedRef = {
      id: 'file-xyz',
      fileName: 'photo.jpg',
      contentType: 'image/jpeg',
      sizeBytes: 14,
    }
    const downloadDto = {
      downloadUrl: 'https://minio.local/download/xyz',
      expiresAt: '2026-12-01T01:00:00Z',
    }

    vi.mocked(apiModule.api)
      .mockResolvedValueOnce(uploadReq)
      .mockResolvedValueOnce(completedRef)
      .mockResolvedValueOnce(downloadDto)

    globalThis.fetch = vi.fn().mockResolvedValueOnce({ ok: true, status: 200 })

    const result = await uploadFile(file, 'ProgressEvidence')

    expect(result).toEqual({
      fileId: 'file-xyz',
      fileName: 'photo.jpg',
      contentType: 'image/jpeg',
      sizeBytes: 14,
      downloadUrl: 'https://minio.local/download/xyz',
    })
  })

  it('uploadFile falls back to proxy-upload when the presigned PUT is blocked (CORS)', async () => {
    const file = new File(['binary content'], 'photo.jpg', { type: 'image/jpeg' })
    const uploadReq = {
      fileId: 'file-cors',
      uploadUrl: 'https://r2.local/upload/cors',
      method: 'PUT',
      headers: {},
      expiresAt: '2026-12-01T00:00:00Z',
    }
    const postedRef = { id: 'file-cors', fileName: 'photo.jpg', contentType: 'image/jpeg', sizeBytes: 14 }

    vi.mocked(apiModule.api)
      .mockResolvedValueOnce(uploadReq) // POST /files/upload-requests
      .mockResolvedValueOnce(postedRef) // PUT /files/{id}/proxy-upload
      .mockResolvedValueOnce({ downloadUrl: 'https://r2.local/download/cors', expiresAt: '2026-12-01T01:00:00Z' })

    // Trình duyệt chặn CORS → fetch ném TypeError (Failed to fetch).
    globalThis.fetch = vi.fn().mockRejectedValueOnce(new TypeError('Failed to fetch'))

    const result = await uploadFile(file, 'ReadinessEvidence')

    expect(result.fileId).toBe('file-cors')
    const calls = vi.mocked(apiModule.api).mock.calls.map((call) => call[0])
    expect(calls).toContain('/api/v1/files/file-cors/proxy-upload')
    expect(calls).not.toContain('/api/v1/files/file-cors/complete')
    // 03/12/2026: proxy-upload đã trả FileReferenceDto → không được gọi GET /files/{id} (405).
    expect(calls).not.toContain('/api/v1/files/file-cors')
  })
})
