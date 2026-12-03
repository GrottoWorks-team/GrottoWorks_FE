import { describe, expect, test } from 'vitest'
import {
  boxGap,
  boxOf,
  DEFAULT_SNAP_SETTINGS,
  sanitizeSnapSettings,
  snapPosition,
} from './snap'
import type { Aabb, SnapSettings } from './snap'
import type { Vec3 } from './types'

const settings = (patch: Partial<SnapSettings> = {}): SnapSettings => ({
  ...DEFAULT_SNAP_SETTINGS,
  ...patch,
})

/** Hộp 2×1×2 đặt tại gốc, góc âm → [0,0,0]..[2,1,2]. */
const neighbor: Aabb = { min: [0, 0, 0], max: [2, 1, 2] }

const size: Vec3 = [1, 1, 1]

describe('boxOf / boxGap', () => {
  test('hộp tính từ TÂM ĐÁY: min.y = position.y', () => {
    const box = boxOf([1, 0.5, 2], [2, 4, 2])
    expect(box).toEqual({ min: [0, 0.5, 1], max: [2, 4.5, 3] })
  })

  test('hai hộp chạm nhau → khoảng cách 0; cách 0,3 m → 0,3', () => {
    expect(boxGap(boxOf([2.5, 0, 1], size), neighbor)).toBeCloseTo(0)
    expect(boxGap(boxOf([2.8, 0, 1], size), neighbor)).toBeCloseTo(0.3)
  })
})

describe('snapPosition — bám lưới', () => {
  test('làm tròn X/Z theo bước 0,5 m', () => {
    const out = snapPosition({
      proposed: [1.24, 0, 2.74],
      size,
      neighbors: [],
      settings: settings({ edge: false }),
    })
    expect(out).toEqual([1, 0, 2.5])
  })

  test('bước lưới 0,25 m', () => {
    const out = snapPosition({
      proposed: [1.24, 0, 2.74],
      size,
      neighbors: [],
      settings: settings({ edge: false, gridStep: 0.25 }),
    })
    expect(out).toEqual([1.25, 0, 2.75])
  })

  test('tắt cả hai → giữ nguyên toạ độ', () => {
    const out = snapPosition({
      proposed: [1.234, 0.111, 2.777],
      size,
      neighbors: [neighbor],
      settings: settings({ grid: false, edge: false }),
    })
    expect(out).toEqual([1.234, 0.111, 2.777])
  })
})

describe('snapPosition — bám cạnh/mặt', () => {
  test('dính sát mặt phải của model khác thay vì theo lưới', () => {
    // Đề xuất 2,6 → hộp [2,1 .. 3,1] cách model 0,3 m → bám về 2,5 (chạm mặt x = 2).
    const out = snapPosition({
      proposed: [2.6, 0, 1],
      size,
      neighbors: [neighbor],
      settings: settings({ grid: false }),
    })
    expect(out).toEqual([2.5, 0, 1])
  })

  test('xếp chồng lên mặt trên model khác (giữ Y = mặt trên)', () => {
    const out = snapPosition({
      proposed: [1, 1.2, 1],
      size,
      neighbors: [neighbor],
      settings: settings({ grid: false }),
    })
    expect(out[1]).toBeCloseTo(1)
  })

  test('ngoài ngưỡng thì không bám (grid tắt)', () => {
    const out = snapPosition({
      proposed: [2.9, 0, 1],
      size,
      neighbors: [neighbor],
      settings: settings({ grid: false, edgeThreshold: 0.2 }),
    })
    expect(out).toEqual([2.9, 0, 1])
  })

  test('model ở xa (không kề) thì không bị "bám vô hình"', () => {
    const far: Aabb = { min: [0, 0, 20], max: [2, 1, 22] }
    const out = snapPosition({
      proposed: [2.6, 0, 1],
      size,
      neighbors: [far],
      settings: settings({ grid: false }),
    })
    expect(out).toEqual([2.6, 0, 1])
  })

  test('căn mép trái: model mới đứng bên trái model khác', () => {
    const out = snapPosition({
      proposed: [-0.7, 0, 1],
      size,
      neighbors: [neighbor],
      settings: settings({ grid: false }),
    })
    expect(out[0]).toBeCloseTo(-0.5)
  })

  test('axes = xz → giữ nguyên Y (ghim lên bề mặt)', () => {
    const out = snapPosition({
      proposed: [1.24, 0.876, 2.74],
      size,
      neighbors: [],
      settings: settings({ edge: false }),
      axes: 'xz',
    })
    expect(out).toEqual([1, 0.876, 2.5])
  })
})

describe('sanitizeSnapSettings', () => {
  test('dữ liệu hỏng → mặc định', () => {
    expect(sanitizeSnapSettings(null)).toEqual(DEFAULT_SNAP_SETTINGS)
    expect(sanitizeSnapSettings('abc')).toEqual(DEFAULT_SNAP_SETTINGS)
    expect(sanitizeSnapSettings({ gridStep: -1, edgeThreshold: 'x' })).toEqual(
      DEFAULT_SNAP_SETTINGS,
    )
  })

  test('giữ giá trị hợp lệ, bổ sung phần thiếu', () => {
    expect(sanitizeSnapSettings({ grid: false, gridStep: 1 })).toEqual({
      ...DEFAULT_SNAP_SETTINGS,
      grid: false,
      gridStep: 1,
    })
  })
})
