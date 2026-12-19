import { createContext, useContext, useState, type ComponentType } from 'react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '@/lib/auth'
import { useCommunities } from '@/features/communities/api'
import type { User } from '@/types'

const WarehouseContext = createContext<string | undefined>(undefined)
export function warehouseScope(user: User | null, selected?: string) {
  const communityId = user?.role === 'PARISH' ? selected || undefined :
    user?.role === 'COMMUNITY' || user?.role === 'MO' ? user.communityId : undefined
  return {
    communityId, prefix: user?.role === 'COMMUNITY' || communityId ? 'community' : 'parish',
    writable: user?.role === 'COMMUNITY' ? Boolean(user.communityId) : user?.role === 'PARISH' && !communityId,
    key: [user?.id, user?.role, user?.parishId, communityId ?? null],
  }
}
export function useWarehouseScope() {
  const { user } = useAuth()
  return warehouseScope(user, useContext(WarehouseContext))
}

/** PARISH may inspect a community warehouse without inheriting write privileges. */
export function withWarehouseScope(Page: ComponentType): ComponentType {
  return function WarehousePage() {
    const { user } = useAuth()
    const { t } = useTranslation()
    const identity = `${user?.id}:${user?.role}:${user?.parishId}:${user?.communityId}`
    const [selection, setSelection] = useState({ identity, id: '' })
    const selected = selection.identity === identity ? selection.id : ''
    const { data: communities = [] } = useCommunities({ enabled: user?.role === 'PARISH' })
    return <WarehouseContext.Provider value={selected}>
      {user?.role === 'PARISH' && <div className="mb-4">
        <label htmlFor="warehouse-scope">{t('warehouse.scope')}</label>{' '}
        <select id="warehouse-scope" value={selected} onChange={e => setSelection({ identity, id: e.target.value })}>
          <option value="">{t('warehouse.parish')}</option>
          {communities.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        {selected && <p>{t('warehouse.readOnly')}</p>}
      </div>}
      <Page key={`${identity}:${selected}`} />
    </WarehouseContext.Provider>
  }
}
