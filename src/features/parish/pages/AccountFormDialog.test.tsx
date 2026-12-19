import { beforeEach, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AccountFormDialog } from './AccountFormDialog'
import type { User } from '@/types'

const actions = vi.hoisted(() => ({ create: vi.fn(), update: vi.fn(), assign: vi.fn() }))
vi.mock('../api', () => ({
  useCreateUser: () => ({ mutateAsync: actions.create }),
  useUpdateUser: () => ({ mutateAsync: actions.update }),
  useAssignUserRole: () => ({ mutateAsync: actions.assign }),
  useRoles: () => ({ data: ['ADMIN', 'PARISH', 'COMMUNITY', 'LEADER', 'MO', 'VOLUNTEER'].map(code => ({ code })) }),
}))
vi.mock('../hooks', () => ({ useCurrentParishId: () => ({ parishId: 'p' }) }))
vi.mock('@/features/communities/api', () => ({ useCommunities: () => ({ data: [{ id: 'a', name: 'Community A' }] }) }))
vi.mock('@/components/ui/toast', () => ({ useToast: () => vi.fn() }))
const account: User = { id: 'u', name: 'Leader', email: 'leader@example.com', role: 'LEADER', communityId: 'a', parishId: 'p', version: 4, skills: [], points: 0, avatarHue: 0 }
beforeEach(() => { vi.clearAllMocks(); actions.create.mockResolvedValue({}); actions.update.mockResolvedValue({ version: 5 }); actions.assign.mockResolvedValue({}) })

it('requires a community when creating a COMMUNITY account', async () => {
  const user = userEvent.setup()
  render(<AccountFormDialog onClose={() => {}} />)
  await user.type(screen.getByLabelText('Tên'), 'Coordinator')
  await user.type(screen.getByLabelText('Email'), 'coordinator@example.com')
  await user.selectOptions(screen.getByLabelText('Vai trò'), 'COMMUNITY')
  expect((screen.getByLabelText('Giáo khu') as HTMLSelectElement).required).toBe(true)
  await user.selectOptions(screen.getByLabelText('Giáo khu'), 'a')
  await user.click(screen.getByRole('button', { name: 'Lưu' }))
  await waitFor(() => expect(actions.create).toHaveBeenCalledWith(expect.objectContaining({ role: 'COMMUNITY', communityId: 'a', parishId: 'p', password: null })))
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
