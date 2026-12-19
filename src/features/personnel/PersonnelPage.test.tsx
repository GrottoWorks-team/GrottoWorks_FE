import { beforeEach, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import PersonnelPage from './PersonnelPage'

let role = 'PARISH'
const save = vi.hoisted(() => vi.fn().mockResolvedValue({}))
vi.mock('@/lib/auth', () => ({ useAuth: () => ({ user: { id: 'manager', role, communityId: role === 'COMMUNITY' ? 'a' : undefined } }) }))
vi.mock('@/components/ui/toast', () => ({ useToast: () => vi.fn() }))
vi.mock('./api', () => ({ useSavePersonnel: () => ({ mutateAsync: save, isPending: false }) }))
vi.mock('@/features/users/api', () => ({ useUsers: () => ({ data: [
  { id: 'direct', name: 'Parish Leader', email: 'direct@example.com', role: 'LEADER', status: 'ACTIVE' },
  { id: 'community', name: 'Community Leader', email: 'a@example.com', role: 'LEADER', communityId: 'a', status: 'ACTIVE' },
  { id: 'locked', name: 'Locked Officer', email: 'locked@example.com', role: 'MO', status: 'LOCKED', version: 3 },
], isPending: false }) }))
beforeEach(() => { role = 'PARISH'; save.mockClear() })
it('PARISH shows all personnel but only edits its own unit', () => {
  render(<PersonnelPage />)
  expect(screen.getByText('Community Leader').closest('tr')?.querySelector('button')).toBeNull()
  expect(screen.getByText('Parish Leader').closest('tr')?.querySelector('button')).toBeTruthy()
})
it('a locked account has no status unlock control and keeps its login email read only', async () => {
  render(<PersonnelPage />)
  fireEvent.click(screen.getByText('Locked Officer').closest('tr')!.querySelector('button')!)
  expect(screen.queryByLabelText('Trạng thái')).toBeNull()
  expect((screen.getByLabelText('Email') as HTMLInputElement).disabled).toBe(true)
  const options = Array.from(screen.getByLabelText('Vai trò').querySelectorAll('option')).map(o => o.value)
  expect(options).toEqual(['LEADER', 'MO', 'VOLUNTEER'])
  fireEvent.click(screen.getByRole('button', { name: 'Lưu' }))
  await waitFor(() => expect(save).toHaveBeenCalled())
  expect(save.mock.calls[0][0].status).toBeUndefined()
})
it('new personnel has no password, membership or inactive-on-create field', () => {
  render(<PersonnelPage />)
  fireEvent.click(screen.getByRole('button', { name: 'Thêm nhân sự' }))
  expect(screen.queryByLabelText('Mật khẩu')).toBeNull()
  expect(screen.queryByLabelText('Trạng thái')).toBeNull()
  expect(screen.getByText(/Chủ tài khoản dùng Quên mật khẩu/)).toBeTruthy()
})
