import { beforeEach, expect, test, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { ToastProvider } from '@/components/ui/toast'
import Register from './Register'
import { api } from '@/lib/api'

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>()
  return { ...actual, api: vi.fn() }
})

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <ToastProvider>
        <MemoryRouter initialEntries={['/register-account']}>
          <Register />
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  vi.mocked(api).mockReset()
  vi.mocked(api).mockResolvedValue({})
})

test('Mã giáo xứ không đúng GUID bị chặn trước khi gọi API', async () => {
  const user = userEvent.setup()
  renderPage()
  await user.type(screen.getByLabelText(/Họ và tên/), 'Giuse Nguyễn Văn A')
  await user.type(screen.getByLabelText(/Địa chỉ Email/), 'a@example.com')
  await user.type(screen.getByLabelText(/Mật khẩu/), 'matkhau123')
  await user.type(screen.getByLabelText(/Mã giáo xứ/), 'khong-phai-guid')
  await user.click(screen.getByRole('checkbox'))
  await user.click(screen.getByRole('button', { name: /Gửi đăng ký/ }))
  expect(await screen.findByText(/Mã giáo xứ phải là GUID/)).toBeDefined()
  expect(api).not.toHaveBeenCalled()
})

test('GUID hợp lệ được gửi nguyên văn tới POST /api/v1/auth/register', async () => {
  const user = userEvent.setup()
  const parishId = '123e4567-e89b-12d3-a456-426614174000'
  renderPage()
  await user.type(screen.getByLabelText(/Họ và tên/), 'Giuse Nguyễn Văn A')
  await user.type(screen.getByLabelText(/Địa chỉ Email/), 'a@example.com')
  await user.type(screen.getByLabelText(/Mật khẩu/), 'matkhau123')
  await user.type(screen.getByLabelText(/Mã giáo xứ/), parishId)
  await user.click(screen.getByRole('checkbox'))
  await user.click(screen.getByRole('button', { name: /Gửi đăng ký/ }))
  await waitFor(() =>
    expect(api).toHaveBeenCalledWith(
      '/api/v1/auth/register',
      expect.objectContaining({
        method: 'POST',
        body: expect.stringContaining(`"parishId":"${parishId}"`),
      }),
    ),
  )
})
