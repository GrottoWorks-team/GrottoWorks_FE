import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/api'
import type { AdminUserDto } from '@/types/identity'

export type PersonnelRole = 'LEADER' | 'MO' | 'VOLUNTEER'
export interface PersonnelInput { displayName: string; phone?: string; email?: string; role?: PersonnelRole; status?: 'ACTIVE' | 'INACTIVE' }

export function useSavePersonnel() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, version, originalRole, ...input }: PersonnelInput & { id?: string; version?: number; originalRole?: string }) => {
      if (!id) return api<AdminUserDto>('/api/v1/personnel', { method: 'POST', body: JSON.stringify(input) })
      const { email: _email, role, ...profile } = input
      let user = await api<AdminUserDto>(`/api/v1/personnel/${id}`, {
        method: 'PATCH', headers: version === undefined ? undefined : { 'If-Match': `"${version}"` }, body: JSON.stringify(profile),
      })
      if (role && role !== originalRole) user = await api<AdminUserDto>(`/api/v1/personnel/${id}/role`, {
        method: 'PUT', headers: { 'If-Match': `"${user.version}"` }, body: JSON.stringify({ role }),
      })
      return user
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['users'] }),
  })
}
