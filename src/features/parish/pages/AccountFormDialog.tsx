import { useCommunities } from '@/features/communities/api'
import { BE_ROLES } from '@/lib/roleMapping'
// ADMIN manages canonical roles and membership. Scoped personnel uses its own form.
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useToast } from '@/components/ui/toast'
import { useAssignUserRole, useCreateUser, useRoles, useUpdateUser } from '../api'
import { useParishScope } from '../hooks'
import { useState } from 'react'
import type { User } from '@/types'

const SELECT_CLS =
  'flex h-10 w-full rounded-md border border-border bg-card px-3 py-2 text-sm text-foreground transition-colors focus-visible:outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30'

const FALLBACK_ROLES = BE_ROLES
const communityIdNeedsValidation = (role: string, id: string) => !['ADMIN', 'PARISH'].includes(role) && Boolean(id)

const schema = z.object({
  name: z.string().trim().min(1, 'features.parish.nameRequired'),
  email: z
    .string()
    .trim()
    .min(1, 'features.parish.emailRequired')
    .email('features.parish.emailInvalid'),
  role: z.string().min(1),
  password: z.string().optional(),
  communityId: z.string(),
})

type FormData = z.infer<typeof schema>

export function AccountFormDialog({
  onClose,
  account,
}: {
  onClose: () => void
  account?: User | null // null/undefined = create
}) {
  const { t } = useTranslation()
  const toast = useToast()
  const editing = Boolean(account)
  const create = useCreateUser()
  const update = useUpdateUser()
  const assignRole = useAssignUserRole()
  const { data: rolesData } = useRoles()
  const scope = useParishScope()
  const [chosenParishId, setChosenParishId] = useState<string>()

  const roleCodes = rolesData?.length ? rolesData.map((r) => r.code) : FALLBACK_ROLES
  // Khi tạo mới, COMMUNITY được suy ra từ phạm vi của Ban hành giáo.
  const availableRoles = editing ? roleCodes : roleCodes.filter((role) => role !== 'COMMUNITY')

  const {
    register,
    watch,
    handleSubmit,
    setValue,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: account
      ? {
          name: account.name,
          email: account.email,
          role: account.role,
          password: '',
          communityId: account.communityId ?? '',
        }
      : { name: '', email: '', role: 'LEADER', password: '', communityId: '' },
  })

  const targetParishId = account?.parishId ?? chosenParishId ?? scope.parishId
  const {
    data: communities = [],
    isPending: communitiesPending,
    isError: communitiesError,
    refetch: refetchCommunities,
  } = useCommunities({ parishId: targetParishId })
  const selectedRole = watch('role')
  const selectedCommunityId = watch('communityId')
  const creatingParish = !editing && selectedRole === 'PARISH'
  const canChangePassword = editing && ['PARISH', 'COMMUNITY', 'LEADER', 'MO', 'VOLUNTEER'].includes(account?.role ?? '')
  const onSubmit = async (data: FormData) => {
    if (canChangePassword && data.password && (
      data.password.length < 8 || data.password.length > 128 ||
      !/\p{L}/u.test(data.password) || !/\p{Nd}/u.test(data.password)
    )) {
      setError('password', { message: 'features.parish.passwordPolicy' })
      return
    }
    if (data.role !== 'ADMIN' && !targetParishId) {
      toast(t('common.required'), 'alert')
      return
    }
    if (data.role === 'COMMUNITY' && !data.communityId) {
      toast(t('personnel.communityRequired'), 'alert')
      return
    }
    const effectiveRole = !editing && data.role === 'PARISH' && data.communityId
      ? 'COMMUNITY'
      : data.role
    if (!editing && communityIdNeedsValidation(effectiveRole, data.communityId) && (
      communitiesPending || communitiesError || !communities.some((c) => c.id === data.communityId)
    )) {
      toast(t('features.parish.communityUnavailable'), 'alert')
      return
    }
    const communityId = ['ADMIN', 'PARISH'].includes(effectiveRole) ? null : data.communityId || null
    try {
      if (editing && account) {
        const updated = await update.mutateAsync({
          id: account.id,
          version: account.version,
          displayName: data.name,
          email: data.email,
          ...(canChangePassword && data.password ? { password: data.password } : {}),
        })
        if (data.role !== account.role || communityId !== (account.communityId ?? null)) {
          await assignRole.mutateAsync({
            id: account.id,
            version: updated.version,
            role: data.role,
            communityId,
            parishId: data.role === 'ADMIN' ? null : targetParishId ?? null,
          })
        }
        toast(t('features.parish.updated', { name: data.name }))
      } else {
        await create.mutateAsync({
          displayName: data.name,
          email: data.email,
          role: effectiveRole,
          communityId,
          parishId: effectiveRole === 'ADMIN' ? null : targetParishId || null,
          password: data.password && data.password.length >= 8 ? data.password : null,
        })
        toast(t('features.parish.created', { name: data.name }))
      }
      onClose()
    } catch (error) {
      toast(error instanceof Error ? error.message : t('common.error'), 'alert')
    }
  }

  const err = (msg?: string) =>
    msg ? <p className="mt-1 text-xs font-semibold text-destructive">{t(msg)}</p> : null

  return (
    <Dialog
      closeOnBackdrop={false}
      open
      onClose={onClose}
      size="md"
      title={editing ? t('features.parish.editAccount') : t('features.parish.createAccount')}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" form="account-form" disabled={isSubmitting}>
            {t('common.save')}
          </Button>
        </>
      }
    >
      <form id="account-form" onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <div>
          <Label htmlFor="account-name">{t('features.parish.name')}</Label>
          <Input id="account-name" {...register('name')} />
          {err(errors.name?.message)}
        </div>
        <div>
          <Label htmlFor="account-email">{t('features.parish.email')}</Label>
          <Input id="account-email" type="email" {...register('email')} />
          {err(errors.email?.message)}
        </div>
        {(!editing || canChangePassword) && (
          <div>
            <Label htmlFor="account-password">{t(editing ? 'features.parish.newPassword' : 'features.parish.password')}</Label>
            <Input id="account-password" type="password" autoComplete="new-password" maxLength={128} placeholder={t(editing ? 'features.parish.keepPasswordHint' : 'features.parish.passwordHint')} {...register('password')} />
            {editing && <p className="mt-1 text-sm text-muted-foreground">{t('features.parish.keepPasswordHint')}</p>}
            {err(errors.password?.message)}
          </div>
        )}
        {!editing && scope.canPickParish && selectedRole !== 'ADMIN' && (
          <div>
            <Label htmlFor="account-parish">{t('features.parish.selectParish')}</Label>
            <select id="account-parish" className={SELECT_CLS} value={targetParishId} required
              onChange={(e) => { setChosenParishId(e.target.value); setValue('communityId', '') }}
              disabled={scope.isPending}>
              <option value="">{t('features.parish.selectParish')}</option>
              {scope.parishes.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </div>
        )}
        <div>
          <Label htmlFor="account-role">{t('features.parish.role')}</Label>
          <select id="account-role" className={SELECT_CLS} {...register('role', {
            onChange: (event) => {
              if (!editing && event.target.value === 'PARISH') setValue('communityId', '')
            },
          })}>
            {availableRoles.map((r) => (
              <option key={r} value={r}>
                {t(`role.be.${r}`, { defaultValue: r })}
              </option>
            ))}
          </select>
        </div>
        {(creatingParish || !['ADMIN', 'PARISH'].includes(selectedRole)) && <div>
          <Label htmlFor="account-community">
            {t(creatingParish ? 'features.parish.communityScope' : 'features.areas.community')}
          </Label>
          <select id="account-community" className={SELECT_CLS} required={selectedRole === 'COMMUNITY'} {...register('communityId')} value={selectedCommunityId}>
            <option value="">{t(creatingParish ? 'features.parish.wholeParish' : 'warehouse.parish')}</option>
            {communities.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          {creatingParish && communitiesPending && <p className="mt-1 text-sm text-muted-foreground">{t('common.loading')}</p>}
          {creatingParish && communitiesError && (
            <div role="alert" className="mt-1 text-sm text-destructive">
              <p>{t('features.parish.communityUnavailable')}</p>
              <Button type="button" variant="outline" onClick={() => void refetchCommunities()}>
                {t('common.retry')}
              </Button>
            </div>
          )}
        </div>}
      </form>
    </Dialog>
  )
}
