import { useQuery } from '@tanstack/react-query'
import { useAuth } from '@/lib/auth'
import { api } from '@/lib/api'

export function useParishName() {
  const { user } = useAuth()
  const id = user?.parishId
  const { data } = useQuery({
    queryKey: ['parish-name', user?.id, id],
    queryFn: () => api<{ name: string }>(`/api/v1/parishes/${id}`),
    enabled: Boolean(id),
  })
  return data?.name
}
