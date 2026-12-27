import { createContext, useContext, useState, type ComponentType } from 'react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '@/lib/auth'
import { useCommunities } from '@/features/communities/api'
import { useParishName } from '@/features/parish/useParishName'
import type { User } from '@/types'

const WarehouseContext = createContext<string | undefined>(undefined)
const WarehouseNameContext = createContext<string | undefined>(undefined)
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
  return {
    ...warehouseScope(user, useContext(WarehouseContext)),
    name: useContext(WarehouseNameContext),
  }
}

/** PARISH may inspect a community warehouse without inheriting write privileges. */
export function withWarehouseScope(Page: ComponentType): ComponentType {
  return function WarehousePage() {
    const { user } = useAuth()
    const { t } = useTranslation()
    const identity = `${user?.id}:${user?.role}:${user?.parishId}:${user?.communityId}`
    const [selection, setSelection] = useState({ identity, id: '' })
    const selected = selection.identity === identity ? selection.id : ''
    const parishName = useParishName()
    const { data: communities = [] } = useCommunities({ enabled: Boolean(user?.parishId) || user?.role === 'PARISH' })
    const current = warehouseScope(user, selected)
    const warehouseName = current.prefix === 'community'
      ? communities.find((community) => community.id === current.communityId)?.name
      : parishName
    return <WarehouseContext.Provider value={selected}>
      <WarehouseNameContext.Provider value={warehouseName}>
        {user?.role === 'PARISH' && <div className="mb-4">
          <label htmlFor="warehouse-scope">{t('warehouse.scope')}</label>{' '}
          <select id="warehouse-scope" value={selected} onChange={e => setSelection({ identity, id: e.target.value })}>
            <option value="">{parishName ?? t('warehouse.parish')}</option>
            {communities.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          {selected && <p>{t('warehouse.readOnly')}</p>}
        </div>}
        <Page key={`${identity}:${selected}`} />
      </WarehouseNameContext.Provider>
    </WarehouseContext.Provider>
  }
}
