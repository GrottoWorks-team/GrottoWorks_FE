import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ToastProvider } from '@/components/ui/toast'
import { SeasonFormDialog } from './SeasonFormDialog'

vi.mock('@/features/parish/hooks', () => ({
  useCurrentParishId: () => ({ parishId: 'p1', isPending: false }),
}))

vi.mock('../api', () => ({
  useCreateSeason: () => ({
    mutateAsync: vi.fn(() => new Promise((resolve) => setTimeout(resolve, 500))),
    isPending: false,
  }),
  useUpdateSeason: () => ({
    mutateAsync: vi.fn(),
    isPending: false,
  }),
  useSeason: () => ({
    data: undefined,
    isPending: false,
  }),
}))

function setup(onClose = vi.fn()) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <SeasonFormDialog onClose={onClose} />
      </ToastProvider>
    </QueryClientProvider>,
  )
}

const setDate = (label: string, value: string) => {
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
}

const submit = () => {
  fireEvent.submit(document.getElementById('season-form')!)
}

describe('SeasonFormDialog validation', () => {
  it.each(['2026-12-24', '2026-12-25'])('chặn ngày bắt đầu %s trước khi gọi API', async (startDate) => {
    const onClose = vi.fn()
    setup(onClose)
    fireEvent.change(screen.getByLabelText('Tên mùa'), { target: { value: 'Mùa thử ngày' } })
    fireEvent.change(screen.getByLabelText(/Tiền được cấp cho mùa/i), { target: { value: '1000000' } })
    setDate('Ngày mở', startDate)
    setDate('Ngày kết thúc', '2027-01-15')
    submit()
    expect(await screen.findByText('Ngày bắt đầu phải trước ngày 24/12 của năm mùa đã chọn')).toBeTruthy()
    expect(onClose).not.toHaveBeenCalled()
  })

  it('bấm nền ngoài giữ dữ liệu, lưu hợp lệ vẫn gọi đóng form', async () => {
    const onClose = vi.fn()
    setup(onClose)
    const name = screen.getByLabelText('Tên mùa') as HTMLInputElement
    fireEvent.change(name, { target: { value: 'Mùa đang nhập' } })
    fireEvent.change(screen.getByLabelText(/Tiền được cấp cho mùa/i), { target: { value: '1000000' } })
    setDate('Ngày mở', '2026-09-15')
    setDate('Ngày kết thúc', '2026-12-24')
    fireEvent.click(screen.getByRole('dialog'))
    expect(onClose).not.toHaveBeenCalled()
    expect(name.value).toBe('Mùa đang nhập')
    expect((screen.getByLabelText('Ngày mở') as HTMLInputElement).value).toBe('2026-09-15')
    submit()
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1))
  })

  it('mùa đã kích hoạt là chỉ-đọc: không có form, không có nút Lưu', () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={client}>
        <ToastProvider>
          <SeasonFormDialog
            onClose={() => {}}
            season={{
              id: 's1',
              parishId: 'p1',
              name: 'Mùa Giáng sinh 2026',
              year: 2026,
              startDate: '2026-10-01',
              endDate: '2027-01-15',
              status: 'ACTIVE',
              budget: 1_200_000_000,
            }}
          />
        </ToastProvider>
      </QueryClientProvider>,
    )

    expect(screen.queryByLabelText('Tên mùa')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Lưu' })).toBeNull()
    expect(screen.getByText(/không sửa được nữa/i)).toBeDefined()
    // Dialog có nút X (Đóng) + nút footer "Đóng"; cả hai đều chỉ đóng, không lưu.
    expect(screen.getAllByRole('button', { name: 'Đóng' }).length).toBeGreaterThan(0)
  })

  it('end trước start → hiện lỗi "Ngày kết thúc phải sau ngày mở"', async () => {
    setup()
    setDate('Ngày mở', '2026-12-24')
    setDate('Ngày kết thúc', '2026-09-15')
    submit()
    expect(await screen.findByText('Ngày kết thúc phải sau ngày mở')).toBeDefined()
  })

  it('end bằng start cũng bị chặn (start ≥ end)', async () => {
    setup()
    setDate('Ngày mở', '2026-09-15')
    setDate('Ngày kết thúc', '2026-09-15')
    submit()
    expect(await screen.findByText('Ngày kết thúc phải sau ngày mở')).toBeDefined()
  })

  it('ngân sách 0 bị chặn — tiền phải lớn hơn 0', async () => {
    setup()
    const nameInput = screen.queryByLabelText(/Tên mùa/i)
    if (nameInput) fireEvent.change(nameInput, { target: { value: 'Mùa 2026' } })
    setDate('Ngày mở', '2026-09-15')
    setDate('Ngày kết thúc', '2026-12-24')
    submit()
    expect(await screen.findByText('Ngân sách không hợp lệ')).toBeDefined()
    expect((screen.getByRole('button', { name: 'Lưu' }) as HTMLButtonElement).disabled).toBe(false)
  })

  it('không còn trường "Cộng đoàn tham gia" (BE không lưu) và end sau start → submit thành công', async () => {
    setup()
    const nameInput = screen.queryByLabelText(/Tên mùa/i)
    if (nameInput) fireEvent.change(nameInput, { target: { value: 'Mùa 2026' } })
    // 07/12/2026: ngân sách phải > 0.
    fireEvent.change(screen.getByLabelText(/Tiền được cấp cho mùa/i), { target: { value: '1000000' } })

    setDate('Ngày mở', '2026-09-15')
    setDate('Ngày kết thúc', '2026-12-24')
    expect(screen.queryByRole('checkbox')).toBeNull()

    submit()
    await waitFor(() =>
      expect((screen.getByRole('button', { name: 'Lưu' }) as HTMLButtonElement).disabled).toBe(
        true,
      ),
    )
    expect(screen.queryByText('Ngày kết thúc phải sau ngày mở')).toBeNull()
  })
})
