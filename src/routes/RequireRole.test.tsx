import { beforeEach, expect, test, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { RequireRole } from './RequireRole'
import type { Role } from '@/types'
let currentUser: { id: string; role: Role; rawRole?: string } | null
vi.mock('@/lib/auth', () => ({ useAuth: () => ({ user: currentUser, isPending: false }) }))
vi.mock('@/pages/Forbidden', () => ({ Forbidden: () => <p>Forbidden</p> }))
beforeEach(() => { currentUser = null })
function show(roles: Role[] = ['PARISH']) {
  render(<MemoryRouter initialEntries={['/community']}><Routes>
    <Route path="/community" element={<RequireRole roles={roles}><p>Protected</p></RequireRole>} />
    <Route path="/volunteer" element={<p>Volunteer</p>} />
    <Route path="/login" element={<p>Login</p>} />
  </Routes></MemoryRouter>)
}
test('unauthenticated users return to login', () => { show(); expect(screen.getByText('Login')).toBeDefined() })
test('canonical volunteer stays mobile-only without needing rawRole', () => {
  currentUser = { id: 'u', role: 'VOLUNTEER' }; show(); expect(screen.getByText('Volunteer')).toBeDefined()
})
test('COMMUNITY cannot enter the PARISH route through the legacy prefix', () => {
  currentUser = { id: 'u', role: 'COMMUNITY', rawRole: 'COMMUNITY' }; show(); expect(screen.getByText('Forbidden')).toBeDefined(); expect(screen.queryByText('Protected')).toBeNull()
})
test('PARISH cannot enter a COMMUNITY route', () => {
  currentUser = { id: 'u', role: 'PARISH' }; show(['COMMUNITY']); expect(screen.getByText('Forbidden')).toBeDefined()
})
test('exact PARISH role enters its own route', () => {
  currentUser = { id: 'u', role: 'PARISH', rawRole: 'PARISH' }; show(); expect(screen.getByText('Protected')).toBeDefined()
})
test('ADMIN does not inherit operational PARISH rights', () => {
  currentUser = { id: 'u', role: 'ADMIN' }; show(); expect(screen.getByText('Forbidden')).toBeDefined()
})
