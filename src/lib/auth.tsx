// Auth context: login qua /api/v1/auth/login, lưu token & refresh-token,
// boot lại phiên bằng /api/v1/users/me. Chặn route theo role: xem src/routes/RequireRole.tsx.
import { createContext, useContext, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { api } from './api'
import { useQueryClient } from '@tanstack/react-query'
import type { User } from '../types'
import type { TokenPair } from '../types/identity'
import i18n from '@/lib/i18n'

// Keep backend role identity; URL prefixes live in roles.ts.
export { normalizeRole } from './roleMapping'
import { normalizeRole } from './roleMapping'

interface AuthContextValue {
  user: User | null
  isPending: boolean
  login: (email: string, password: string) => Promise<User>
  logout: () => Promise<void>
  /** Tải lại user từ /api/v1/users/me. */
  refresh: () => Promise<User>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const cache = useQueryClient()
  const [user, setUser] = useState<User | null>(null)
  const [isPending, setIsPending] = useState(() => Boolean(localStorage.getItem('grotto-token')))

  // BE thật là nguồn duy nhất — không còn fallback sang lớp mock. Lỗi ở đây
  // nghĩa là phiên hỏng thật, và useEffect bên dưới sẽ xoá token.
  const fetchProfile = async (): Promise<User> => {
    const p = await api<any>('/api/v1/users/me')
    const role = normalizeRole(p.role)
    if (!role) throw new Error('AUTH_ROLE_UNSUPPORTED')
    const u: User = {
      id: p.id,
      name: p.displayName ?? p.name ?? i18n.t('common.user'),
      email: p.email,
      role,
      rawRole: p.role,
      communityId: p.communityId,
      parishId: p.parishId,
      // BE chỉ trả `skillIds` (GUID) — tên kỹ năng được dịch ở UI bằng danh mục
      // /api/v1/skills. Trước đây GUID bị nhét vào `skills` nên UI in ra GUID.
      skills: [],
      skillIds: p.skillIds ?? [],
      points: p.points ?? 0,
      avatarHue: 45,
    }
    setUser(u)
    return u
  }

  useEffect(() => {
    if (!localStorage.getItem('grotto-token')) return
    fetchProfile()
      .catch(() => {
        localStorage.removeItem('grotto-token')
        localStorage.removeItem('grotto-refresh-token')
      })
      .finally(() => setIsPending(false))
  }, [])

  const login = async (email: string, password: string) => {
    cache.clear()
    // Đăng nhập chỉ đi Identity service thật. Sai mật khẩu → 401 nổi lên cho
    // Login page hiện lỗi; không nuốt lỗi rồi thử đường khác.
    const tokenPair = await api<TokenPair>('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    })

    localStorage.setItem('grotto-token', tokenPair.accessToken)
    localStorage.setItem('grotto-refresh-token', tokenPair.refreshToken)

    try {
      return await fetchProfile()
    } catch (error) {
      localStorage.removeItem('grotto-token')
      localStorage.removeItem('grotto-refresh-token')
      cache.clear()
      setUser(null)
      throw error
    }
  }

  const refresh = async () => {
    const profile = await fetchProfile()
    cache.clear()
    return profile
  }

  const logout = async () => {
    const refreshToken = localStorage.getItem('grotto-refresh-token')
    try {
      if (refreshToken) {
        await api('/api/v1/auth/logout', {
          method: 'POST',
          body: JSON.stringify({ refreshToken }),
        })
      }
    } catch {
      // Thu hồi refresh token thất bại (mạng, token đã hết hạn) không được
      // chặn việc đăng xuất ở client — vẫn xoá phiên bên dưới.
    }
    localStorage.removeItem('grotto-token')
    localStorage.removeItem('grotto-refresh-token')
    cache.clear()
    setUser(null)
  }

  return (
    <AuthContext.Provider value={{ user, isPending, login, logout, refresh }}>
      {children}
    </AuthContext.Provider>
  )
}

const DEFAULT_AUTH: AuthContextValue = {
  user: null,
  isPending: false,
  login: async () => { throw new Error('AuthProvider missing') },
  logout: async () => {},
  refresh: async () => { throw new Error('AuthProvider missing') },
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  return ctx ?? DEFAULT_AUTH
}
