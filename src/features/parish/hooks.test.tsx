import { expect, it, vi } from 'vitest'
import { renderHook } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import type { ReactNode } from 'react'
import { useParishScope } from './hooks'
let role = 'COMMUNITY'
vi.mock('@/lib/auth', () => ({ useAuth: () => ({ user: { role, parishId: 'own-parish' } }) }))
vi.mock('./api', () => ({ useParishes: () => ({ data: [{ id: 'first' }, { id: 'other' }], isPending: false }) }))
function wrapper({ children }: { children: ReactNode }) { return <MemoryRouter initialEntries={['/?parish=other']}>{children}</MemoryRouter> }
it.each(['PARISH', 'COMMUNITY', 'LEADER', 'MO'])('%s cannot expand scope through a parish URL parameter', current => {
  role = current
  const { result } = renderHook(useParishScope, { wrapper })
  expect(result.current.parishId).toBe('own-parish')
  expect(result.current.canPickParish).toBe(false)
})
it('ADMIN keeps the selected parish URL', () => {
  role = 'ADMIN'
  const { result } = renderHook(useParishScope, { wrapper })
  expect(result.current.parishId).toBe('other')
  expect(result.current.canPickParish).toBe(true)
})
