import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '@/lib/auth'
import { Forbidden } from '@/pages/Forbidden'
import type { Role } from '@/types'

// Chặn route theo role: chưa đăng nhập → /login; sai role → trang 403 thật.
export function RequireRole({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const { user, isPending } = useAuth()
  const location = useLocation()
  if (isPending) return null
  // Giữ đường dẫn quay lại sau khi đăng nhập (kể cả query/hash).
  if (!user)
    return (
      <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
    )
  if (user.role === 'VOLUNTEER' || user.rawRole === 'VOLUNTEER') return <Navigate to="/volunteer" replace />
  // Canonical roles must match exactly; a route prefix never grants another role's rights.
  if (!roles.includes(user.role))
    return <Forbidden />
  return <>{children}</>
}
