import { render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import { AxisBarChart, BarRows, ColumnChart, PercentRing, StockBars, niceAxisMax } from './Charts'

// Hai lỗi từng gặp khi gắn số thật vào chart của Pen, khoá lại bằng test:
//   1. Thanh tồn kho của mặt hàng 0/20 vẫn vẽ một vạch ~2% (trông như "đã có hàng").
//   2. Vòng % ăn giá trị ngoài 0–100 khi mùa chưa có ngân sách / vượt dự toán.

it('vòng % kẹp giá trị ngoài khoảng 0–100', () => {
  const { rerender } = render(<PercentRing percent={-20} label="xong" ariaLabel="ring" />)
  expect(screen.getByText('0%')).toBeDefined()
  rerender(<PercentRing percent={180} label="xong" ariaLabel="ring" />)
  expect(screen.getByText('100%')).toBeDefined()
})

it('thanh tồn kho không vẽ vạch khi chưa có hàng', () => {
  const { container } = render(
    <StockBars
      ariaLabel="stock"
      enoughLabel="Đủ"
      shortLabel={(missing) => `Thiếu ${missing}`}
      rows={[
        { label: 'Đá dăm', available: 0, required: 20 },
        { label: 'Gạch thẻ', available: 800, required: 800 },
      ]}
    />,
  )
  const fills = [...container.querySelectorAll('div[style*="width"]')].map(
    (node) => (node as HTMLDivElement).style.width,
  )
  // 0/20 → 0%, 800/800 → 100%
  expect(fills).toEqual(['0%', '100%'])
})

it('cột dọc vẽ nhãn riêng khi cần thay cho giá trị', () => {
  render(
    <ColumnChart
      ariaLabel="columns"
      data={[
        { label: 'Quyên góp', value: 0, display: '0.00' },
        { label: 'Mua qua đơn', value: 6, display: '6.00' },
      ]}
    />,
  )
  expect(screen.getByText('0.00')).toBeDefined()
  expect(screen.getByText('6.00')).toBeDefined()
  expect(screen.queryByText('6')).toBeNull()
})

it('trần trục làm tròn lên bội số đẹp và chia hết cho số vạch', () => {
  expect(niceAxisMax(80)).toBe(80)
  expect(niceAxisMax(31.72)).toBe(40)
  expect(niceAxisMax(0)).toBe(1)
})

it('cột vượt trần cũ (8 triệu) không tràn ra ngoài khung chart', () => {
  // 04/12/2026: trang Tài chính mùa có 80 triệu nhưng trục để 8 ⇒ cột cao gấp 10 lần khung,
  // tràn lên che tiêu đề/legend của thẻ. Cột phải bị kẹp trong plot.
  const { container } = render(
    <AxisBarChart
      ariaLabel="money"
      axisMax={8}
      plotHeight={196}
      data={[{ label: 'Quyên góp', value: 80, display: '80.00' }]}
    />,
  )
  const bar = container.querySelector('span[style*="height"]') as HTMLSpanElement
  expect(parseInt(bar.style.height, 10)).toBeLessThanOrEqual(196 - 18)
})

it('thanh ngang dùng thang cố định để so sánh được giữa các dòng', () => {
  const { container } = render(
    <BarRows ariaLabel="bars" max={10} rows={[{ label: 'Đang mở', value: 2 }]} />,
  )
  // 2/10 = 20% chứ không phải 100% (max tự suy từ chính dòng đó).
  const fill = container.querySelector('[data-chart-fill]') as HTMLDivElement
  expect(fill.style.width).toBe('20%')
})
