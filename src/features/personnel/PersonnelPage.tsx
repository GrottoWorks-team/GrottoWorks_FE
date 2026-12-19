import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '@/lib/auth'
import { useUsers } from '@/features/users/api'
import { PageHeader } from '@/components/shared/PageHeader'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Dialog } from '@/components/ui/dialog'
import { useToast } from '@/components/ui/toast'
import { useSavePersonnel, type PersonnelRole } from './api'
import type { User } from '@/types'

const ROLES: PersonnelRole[] = ['LEADER', 'MO', 'VOLUNTEER']
const SELECT_CLS = 'flex h-10 w-full rounded-md border border-border bg-card px-3 text-sm'
export default function PersonnelPage() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const { data = [], isPending, error } = useUsers({ withSkills: false })
  const [editing, setEditing] = useState<User | null | undefined>()
  const canManage = user?.role === 'PARISH' || (user?.role === 'COMMUNITY' && Boolean(user.communityId))
  const canEdit = (row: User) => canManage && ROLES.includes(row.role as PersonnelRole) &&
    (row.communityId ?? null) === (user?.role === 'PARISH' ? null : user?.communityId ?? null)
  return <div className="space-y-4">
    <PageHeader title={t('personnel.title')} actions={canManage ? <Button onClick={() => setEditing(null)}>{t('personnel.create')}</Button> : undefined} />
    {isPending ? <p>{t('common.loading')}</p> : error ? <p role="alert">{error.message}</p> : <table className="w-full text-left">
      <thead><tr><th>{t('features.parish.name')}</th><th>{t('features.parish.email')}</th><th>{t('features.parish.role')}</th><th>{t('common.status')}</th><th>{t('common.actions')}</th></tr></thead>
      <tbody>{data.map(row => <tr key={row.id} className="border-b border-border">
        <td className="py-3">{row.name}</td><td>{row.email}</td><td>{t(`role.be.${row.role}`)}</td><td>{row.status}</td>
        <td>{canEdit(row) && <Button variant="outline" onClick={() => setEditing(row)}>{t('common.edit')}</Button>}</td>
      </tr>)}</tbody>
    </table>}
    {editing !== undefined && <PersonnelDialog account={editing} onClose={() => setEditing(undefined)} />}
  </div>
}

function PersonnelDialog({ account, onClose }: { account: User | null; onClose: () => void }) {
  const { t } = useTranslation()
  const toast = useToast()
  const save = useSavePersonnel()
  const [name, setName] = useState(account?.name ?? '')
  const [email, setEmail] = useState(account?.email ?? '')
  const [phone, setPhone] = useState(account?.phone ?? '')
  const [role, setRole] = useState<PersonnelRole>((account?.role as PersonnelRole) ?? 'VOLUNTEER')
  const [status, setStatus] = useState<'ACTIVE' | 'INACTIVE'>(account?.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE')
  return <Dialog closeOnBackdrop={false} open onClose={onClose} title={t(account ? 'personnel.edit' : 'personnel.create')} footer={<Button form="personnel-form" type="submit" disabled={save.isPending}>{t('common.save')}</Button>}>
    <form id="personnel-form" className="space-y-4" onSubmit={async e => {
      e.preventDefault()
      try {
        await save.mutateAsync({ id: account?.id, version: account?.version, originalRole: account?.role,
          displayName: name.trim(), email: account ? undefined : email.trim(), phone: phone || undefined, role,
          status: !account || account.status === 'LOCKED' ? undefined : status })
        onClose()
      } catch (error) { toast(error instanceof Error ? error.message : t('common.error'), 'alert') }
    }}>
      <Label htmlFor="personnel-name">{t('features.parish.name')}</Label><Input id="personnel-name" required maxLength={120} value={name} onChange={e => setName(e.target.value)} />
      <Label htmlFor="personnel-email">{t('features.parish.email')}</Label><Input id="personnel-email" type="email" required disabled={Boolean(account)} value={email} onChange={e => setEmail(e.target.value)} />
      <Label htmlFor="personnel-phone">{t('features.parish.phone')}</Label><Input id="personnel-phone" value={phone} onChange={e => setPhone(e.target.value)} />
      <Label htmlFor="personnel-role">{t('features.parish.role')}</Label><select id="personnel-role" className={SELECT_CLS} value={role} onChange={e => setRole(e.target.value as PersonnelRole)}>{ROLES.map(r => <option key={r} value={r}>{t(`role.be.${r}`)}</option>)}</select>
      {account && account.status !== 'LOCKED' && <><Label htmlFor="personnel-status">{t('common.status')}</Label><select id="personnel-status" className={SELECT_CLS} value={status} onChange={e => setStatus(e.target.value as typeof status)}><option value="ACTIVE">{t('personnel.active')}</option><option value="INACTIVE">{t('personnel.inactive')}</option></select></>}
      {!account && <p>{t('personnel.invitationHint')}</p>}
    </form>
  </Dialog>
}
