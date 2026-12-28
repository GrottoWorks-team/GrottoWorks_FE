import { beforeEach, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AccountFormDialog } from './AccountFormDialog'
import type { User } from '@/types'

const actions = vi.hoisted(() => ({
  create: vi.fn(), update: vi.fn(), assign: vi.fn(),
  roles: ['ADMIN', 'PARISH', 'COMMUNITY', 'LEADER', 'MO', 'VOLUNTEER'],
  communities: [{ id: 'a', name: 'Community A' }],
  communitiesError: false,
  refetchCommunities: vi.fn(),
}))
vi.mock('../api', () => ({
  useCreateUser: () => ({ mutateAsync: actions.create }),
  useUpdateUser: () => ({ mutateAsync: actions.update }),
  useAssignUserRole: () => ({ mutateAsync: actions.assign }),
  useRoles: () => ({ data: actions.roles.map(code => ({ code })) }),
}))
vi.mock('../hooks', () => ({ useParishScope: () => ({ parishId: 'p', canPickParish: false, parishes: [], isPending: false }) }))
vi.mock('@/features/communities/api', () => ({ useCommunities: () => ({
  data: actions.communities, isPending: false, isError: actions.communitiesError,
  refetch: actions.refetchCommunities,
}) }))
vi.mock('@/components/ui/toast', () => ({ useToast: () => vi.fn() }))
const account: User = { id: 'u', name: 'Leader', email: 'leader@example.com', role: 'LEADER', communityId: 'a', parishId: 'p', version: 4, skills: [], points: 0, avatarHue: 0 }
beforeEach(() => {
  vi.clearAllMocks()
  actions.roles = ['ADMIN', 'PARISH', 'COMMUNITY', 'LEADER', 'MO', 'VOLUNTEER']
  actions.communities = [{ id: 'a', name: 'Community A' }]
  actions.communitiesError = false
  actions.create.mockResolvedValue({})
  actions.update.mockResolvedValue({ version: 5 })
  actions.assign.mockResolvedValue({})
})

it.each(['complete', 'missing-community', 'fallback'])('creates COMMUNITY through Parish + community with %s role data', async (mode) => {
  if (mode === 'missing-community') actions.roles = ['ADMIN', 'PARISH', 'LEADER', 'MO', 'VOLUNTEER']
  if (mode === 'fallback') actions.roles = []
  const user = userEvent.setup()
  render(<AccountFormDialog onClose={() => {}} />)
  await user.type(screen.getByLabelText('Tên'), 'Coordinator')
  await user.type(screen.getByLabelText('Email'), 'coordinator@example.com')
  const roleSelect = screen.getByLabelText('Vai trò') as HTMLSelectElement
  expect(Array.from(roleSelect.options).some(option => option.value === 'COMMUNITY')).toBe(false)
  await user.selectOptions(screen.getByLabelText('Vai trò'), 'PARISH')
  await user.selectOptions(screen.getByLabelText('Giáo khu/cộng đoàn phụ trách'), 'a')
  await user.click(screen.getByRole('button', { name: 'Lưu' }))
  await waitFor(() => expect(actions.create).toHaveBeenCalledWith(expect.objectContaining({ role: 'COMMUNITY', communityId: 'a', parishId: 'p', password: null })))
})

it('creates PARISH for the entire parish and resets a previous role’s community selection', async () => {
  const user = userEvent.setup()
  render(<AccountFormDialog onClose={() => {}} />)
  await user.type(screen.getByLabelText('Tên'), 'Parish user')
  await user.type(screen.getByLabelText('Email'), 'parish@example.com')
  await user.selectOptions(screen.getByLabelText('Giáo khu'), 'a')
  await user.selectOptions(screen.getByLabelText('Vai trò'), 'PARISH')
  expect((screen.getByLabelText('Giáo khu/cộng đoàn phụ trách') as HTMLSelectElement).value).toBe('')
  expect(screen.getByRole('option', { name: 'Toàn giáo xứ' })).toBeDefined()
  await user.click(screen.getByRole('button', { name: 'Lưu' }))
  await waitFor(() => expect(actions.create).toHaveBeenCalledWith(expect.objectContaining({ role: 'PARISH', communityId: null, parishId: 'p' })))
})

it('clears parish and community scope when creating ADMIN', async () => {
  const user = userEvent.setup()
  render(<AccountFormDialog onClose={() => {}} />)
  await user.type(screen.getByLabelText('Tên'), 'Admin user')
  await user.type(screen.getByLabelText('Email'), 'admin@example.com')
  await user.selectOptions(screen.getByLabelText('Vai trò'), 'PARISH')
  await user.selectOptions(screen.getByLabelText('Giáo khu/cộng đoàn phụ trách'), 'a')
  await user.selectOptions(screen.getByLabelText('Vai trò'), 'ADMIN')
  expect(screen.queryByLabelText('Giáo khu/cộng đoàn phụ trách')).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Lưu' }))
  await waitFor(() => expect(actions.create).toHaveBeenCalledWith(expect.objectContaining({ role: 'ADMIN', communityId: null, parishId: null })))
})

it('keeps direct COMMUNITY selection and unchanged permissions when editing', async () => {
  const user = userEvent.setup()
  render(<AccountFormDialog account={{ ...account, role: 'COMMUNITY' }} onClose={() => {}} />)
  const roleSelect = screen.getByLabelText('Vai trò') as HTMLSelectElement
  expect(roleSelect.value).toBe('COMMUNITY')
  expect(roleSelect.selectedOptions[0].textContent).toBe('Ban hành giáo')
  expect((screen.getByLabelText('Giáo khu') as HTMLSelectElement).value).toBe('a')
  await user.click(screen.getByRole('button', { name: 'Lưu' }))
  await waitFor(() => expect(actions.update).toHaveBeenCalled())
  expect(actions.assign).not.toHaveBeenCalled()
})

it('does not invent a community when the parish has none', async () => {
  actions.communities = []
  const user = userEvent.setup()
  render(<AccountFormDialog onClose={() => {}} />)
  await user.selectOptions(screen.getByLabelText('Vai trò'), 'PARISH')
  const scope = screen.getByLabelText('Giáo khu/cộng đoàn phụ trách') as HTMLSelectElement
  expect(scope.value).toBe('')
  expect(scope.options).toHaveLength(1)
})

it('blocks an unverified community and offers retry after a load error', async () => {
  const user = userEvent.setup()
  const view = render(<AccountFormDialog onClose={() => {}} />)
  await user.type(screen.getByLabelText('Tên'), 'Community user')
  await user.type(screen.getByLabelText('Email'), 'community@example.com')
  await user.selectOptions(screen.getByLabelText('Vai trò'), 'PARISH')
  await user.selectOptions(screen.getByLabelText('Giáo khu/cộng đoàn phụ trách'), 'a')
  actions.communitiesError = true
  view.rerender(<AccountFormDialog onClose={() => {}} />)
  expect(screen.getByRole('alert')).toBeDefined()
  await user.click(screen.getByRole('button', { name: 'Lưu' }))
  await waitFor(() => expect((screen.getByRole('button', { name: 'Lưu' }) as HTMLButtonElement).disabled).toBe(false))
  expect(actions.create).not.toHaveBeenCalled()
  await user.click(screen.getByRole('button', { name: 'Thử lại' }))
  expect(actions.refetchCommunities).toHaveBeenCalledTimes(1)
})

it('keeps unchanged membership omitted and clears it explicitly only when selected', async () => {
  const user = userEvent.setup()
  const view = render(<AccountFormDialog account={account} onClose={() => {}} />)
  await user.click(screen.getByRole('button', { name: 'Lưu' }))
  await waitFor(() => expect(actions.update).toHaveBeenCalledWith({ id: 'u', version: 4, displayName: 'Leader', email: 'leader@example.com' }))
  expect(actions.assign).not.toHaveBeenCalled()
  view.unmount()
  render(<AccountFormDialog account={account} onClose={() => {}} />)
  await user.selectOptions(screen.getByLabelText('Giáo khu'), '')
  await user.click(screen.getByRole('button', { name: 'Lưu' }))
  await waitFor(() => expect(actions.assign).toHaveBeenCalledWith({ id: 'u', version: 5, role: 'LEADER', communityId: null, parishId: 'p' }))
})

it.each(['COMMUNITY', 'LEADER', 'MO'] as const)('preserves the existing %s community when options arrive after the form opens', async (role) => {
  actions.communities = []
  const user = userEvent.setup()
  const onClose = vi.fn()
  const view = render(<AccountFormDialog account={{ ...account, role }} onClose={onClose} />)
  actions.communities = [{ id: 'a', name: 'Community A' }]
  view.rerender(<AccountFormDialog account={{ ...account, role }} onClose={onClose} />)
  expect((screen.getByLabelText('Giáo khu') as HTMLSelectElement).value).toBe('a')
  await user.clear(screen.getByLabelText('Tên'))
  await user.type(screen.getByLabelText('Tên'), 'Updated name')
  await user.click(screen.getByRole('button', { name: 'Lưu' }))
  await waitFor(() => expect(actions.update).toHaveBeenCalledWith({ id: 'u', version: 4, displayName: 'Updated name', email: 'leader@example.com' }))
  expect(actions.assign).not.toHaveBeenCalled()
  expect(onClose).toHaveBeenCalledTimes(1)
})


it.each(['PARISH', 'COMMUNITY', 'LEADER', 'MO', 'VOLUNTEER'] as const)('updates %s password when supplied and omits it when blank', async (role) => {
  const target = { ...account, role, communityId: role === 'PARISH' ? undefined : 'a' }
  const user = userEvent.setup()
  const view = render(<AccountFormDialog account={target} onClose={() => {}} />)
  await user.click(screen.getByRole('button', { name: 'Lưu' }))
  await waitFor(() => expect(actions.update).toHaveBeenCalledTimes(1))
  expect(actions.update.mock.calls[0][0]).not.toHaveProperty('password')
  view.unmount()
  render(<AccountFormDialog account={target} onClose={() => {}} />)
  await user.type(screen.getByLabelText('Mật khẩu mới'), 'NewPassword123')
  await user.click(screen.getByRole('button', { name: 'Lưu' }))
  await waitFor(() => expect(actions.update).toHaveBeenCalledTimes(2))
  expect(actions.update.mock.calls[1][0]).toEqual(expect.objectContaining({ id: 'u', password: 'NewPassword123' }))
})

it.each(['short1', 'LettersOnly', '123456789'])('rejects invalid new password %s without submitting', async (password) => {
  const user = userEvent.setup()
  render(<AccountFormDialog account={account} onClose={() => {}} />)
  await user.type(screen.getByLabelText('Mật khẩu mới'), password)
  await user.click(screen.getByRole('button', { name: 'Lưu' }))
  expect(await screen.findByText(/Mật khẩu phải có 8–128 ký tự/)).toBeDefined()
  expect(actions.update).not.toHaveBeenCalled()
})

it('does not offer password updates for an ADMIN account', () => {
  render(<AccountFormDialog account={{ ...account, role: 'ADMIN' }} onClose={() => {}} />)
  expect(screen.queryByLabelText('Mật khẩu mới')).toBeNull()
})
