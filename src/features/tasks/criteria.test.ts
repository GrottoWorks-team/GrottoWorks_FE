import { describe, expect, it } from 'vitest'
import { CRITERIA_MAX_LENGTH, criteriaEditorLines, joinCriteria, splitCriteria } from './criteria'

describe('task completion criteria', () => {
  it('tách nhiều tiêu chí theo dòng, bỏ dòng trống và khoảng trắng thừa', () => {
    expect(splitCriteria('Dựng xong khung\n\n  Phủ bạt kín  \r\nKiểm tra đèn')).toEqual([
      'Dựng xong khung',
      'Phủ bạt kín',
      'Kiểm tra đèn',
    ])
    expect(splitCriteria(null)).toEqual([])
  })

  it('gộp danh sách thành text, rỗng → null', () => {
    expect(joinCriteria(['  Dựng khung ', '', 'Phủ bạt'])).toBe('Dựng khung\nPhủ bạt')
    expect(joinCriteria(['   ', ''])).toBeNull()
  })

  it('editor luôn có ít nhất 1 dòng để nhập', () => {
    expect(criteriaEditorLines('')).toEqual([''])
    expect(criteriaEditorLines('A\nB')).toEqual(['A', 'B'])
  })

  it('chặn vượt quá giới hạn 4000 ký tự của BE', () => {
    const joined = joinCriteria(['x'.repeat(CRITERIA_MAX_LENGTH + 50)])
    expect(joined).not.toBeNull()
    expect(joined!.length).toBe(CRITERIA_MAX_LENGTH)
  })
})
