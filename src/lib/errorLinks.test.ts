import { describe, expect, it } from 'vitest'
import { errorLinks } from './errorLinks'

describe('errorLinks', () => {
  it('lấy lối tắt từ menu thật của vai, tối đa 4 mục', () => {
    const links = errorLinks('LEADER', '/khong-ton-tai')
    expect(links.length).toBe(4)
    expect(links[0].to).toBe('/leader')
    // Mọi đích phải nằm trong menu của vai — trước đây trang lỗi tự ghép
    // `/leader/inventory` (không tồn tại) nên bấm vào lại ra 404.
    for (const link of links) expect(link.to.startsWith('/leader')).toBe(true)
  })

  it('bỏ khu vực vừa bị chặn để không trỏ lại đúng chỗ vừa lỗi', () => {
    const links = errorLinks('LEADER', '/parish/accounts')
    expect(links.some((link) => link.to.startsWith('/parish'))).toBe(false)
    expect(links.length).toBe(4)
  })

  it('chưa đăng nhập thì không có lối tắt', () => {
    expect(errorLinks(undefined, '/x')).toEqual([])
  })
})
