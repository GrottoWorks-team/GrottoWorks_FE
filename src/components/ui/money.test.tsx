// 07/12/2026 — tiền phải > 0: ô tiền rỗng/0 không hiện dòng "= 0 ₫" vô nghĩa.
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { MoneyInput } from './money'

describe('MoneyInput — dòng số tiền đã nhập', () => {
  it('không hiện gợi ý khi ô trống hoặc bằng 0, hiện khi > 0', () => {
    const { rerender } = render(<MoneyInput value="" onChange={() => {}} showFormatted />)
    expect(screen.queryByText(/^= /)).toBeNull()

    rerender(<MoneyInput value="0" onChange={() => {}} showFormatted />)
    expect(screen.queryByText(/^= /)).toBeNull()

    rerender(<MoneyInput value="1500000" onChange={() => {}} showFormatted />)
    expect(screen.getByText('= 1.500.000 ₫')).toBeDefined()
  })
})
