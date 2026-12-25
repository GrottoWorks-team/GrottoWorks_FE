import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { AccountFormDialog } from './AccountFormDialog'

const mocks = vi.hoisted(() => ({ create: vi.fn(), close: vi.fn() }))
vi.mock('../hooks', () => ({ useParishScope: () => ({
  parishId: 'b', canPickParish: true, isPending: false,
  parishes: [{ id: 'a', name: 'Parish A' }, { id: 'b', name: 'Parish B' }],
}) }))
vi.mock('../api', () => ({
  useRoles: () => ({ data: [] }),
  useCreateUser: () => ({ mutateAsync: mocks.create }),
  useUpdateUser: () => ({}), useAssignUserRole: () => ({}),
}))
vi.mock('@/components/ui/toast', () => ({ useToast: () => vi.fn() }))
vi.mock('@/features/communities/api', () => ({ useCommunities: ({ parishId }: { parishId: string }) => ({
  data: [{ id: `${parishId}-community`, name: `Community ${parishId}` }], isPending: false, isError: false,
}) }))
beforeEach(() => { vi.clearAllMocks(); mocks.create.mockResolvedValue({}) })
it('starts with selected parish and clears old community when parish changes', () => {
  render(<AccountFormDialog onClose={mocks.close} />)
  const parish = document.getElementById('account-parish') as HTMLSelectElement
  const community = document.getElementById('account-community') as HTMLSelectElement
  expect(parish.value).toBe('b')
  fireEvent.change(community, { target: { value: 'b-community' } })
  fireEvent.change(parish, { target: { value: 'a' } })
  expect(community.value).toBe('')
  expect(screen.getByText('Community a')).toBeDefined()
  expect(screen.queryByText('Community b')).toBeNull()
})
it('creates a community committee account in the explicitly chosen parish', async () => {
  render(<AccountFormDialog onClose={mocks.close} />)
  fireEvent.change(document.getElementById('account-name')!, { target: { value: 'Test user' } })
  fireEvent.change(document.getElementById('account-email')!, { target: { value: 'test@example.invalid' } })
  fireEvent.change(document.getElementById('account-role')!, { target: { value: 'PARISH' } })
  fireEvent.change(document.getElementById('account-parish')!, { target: { value: 'a' } })
  fireEvent.change(document.getElementById('account-community')!, { target: { value: 'a-community' } })
  fireEvent.submit(document.getElementById('account-form')!)
  await waitFor(() => expect(mocks.create).toHaveBeenCalledWith(expect.objectContaining({
    role: 'COMMUNITY', parishId: 'a', communityId: 'a-community',
  })))
  expect(mocks.close).toHaveBeenCalled()
})
