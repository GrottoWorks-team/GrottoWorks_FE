// Sổ quỹ thu/chi (P1-5) — /community/fund-ledger (ban hành giáo ghi/huỷ) và
// /leader|/material-officer/fund-ledger (chỉ đọc). Sổ quỹ là nguồn của "số dư quỹ"
// trong bản công bố chi thu, nên ghi/huỷ chỉ được khi mùa chưa công bố.
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Ban, Plus, Wallet } from 'lucide-react'
import { PageHeader } from '@/components/shared/PageHeader'
import { EmptyState } from '@/components/shared/EmptyState'
import { StatCard } from '@/components/shared/StatCard'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { MoneyInput } from '@/components/ui/money'
import { Textarea } from '@/components/ui/textarea'
import { useToast } from '@/components/ui/toast'
import { useAuth } from '@/lib/auth'
import { formatVnd, viDate } from '@/lib/format'
import { useSeasons } from '@/features/season/api'
import { useSeasonContext } from '@/features/season/season-context'
import { useUsers } from '@/features/users/api'
import {
  useFundLedger,
  useFundLedgerSummary,
  useRecordFundTransaction,
  useVoidFundTransaction,
  type FundTransactionCategory,
  type FundTransactionDto,
  type FundTransactionKind,
} from '../api'

const SELECT_CLS =
  'flex h-9 rounded-md border border-border bg-card px-2.5 py-1 text-xs text-foreground transition-colors focus-visible:outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30'

const CATEGORIES: FundTransactionCategory[] = ['DONATION', 'PURCHASE', 'REFUND', 'OTHER']

const today = () => new Date().toISOString().slice(0, 10)

export default function FundLedgerPage() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const { seasonId: headerSeasonId } = useSeasonContext()
  const { data: seasons = [] } = useSeasons()
  const canWrite = user?.role === 'PARISH'

  const [seasonId, setSeasonId] = useState(headerSeasonId ?? '')
  const [kind, setKind] = useState<FundTransactionKind | ''>('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [page, setPage] = useState(1)
  const pageSize = 20
  const [recording, setRecording] = useState(false)
  const [voiding, setVoiding] = useState<FundTransactionDto | null>(null)

  useEffect(() => {
    if (headerSeasonId) setSeasonId((current) => current || headerSeasonId)
  }, [headerSeasonId])

  useEffect(() => {
    if (seasonId) return
    const fallback = seasons.find((season) => season.status === 'ACTIVE') ?? seasons[0]
    if (fallback) setSeasonId(fallback.id)
  }, [seasonId, seasons])

  const { data, isPending } = useFundLedger(
    seasonId || undefined,
    { kind, from: from || undefined, to: to || undefined, page, size: pageSize },
    { enabled: Boolean(seasonId) },
  )
  const { data: summary } = useFundLedgerSummary(seasonId || undefined, Boolean(seasonId))

  const rows = data?.data ?? []
  const info = data?.page ?? { page: 1, size: pageSize, totalItems: 0, totalPages: 1 }

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('features.fundLedger.title')}
        sub={t('features.fundLedger.sub')}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <select
              className={SELECT_CLS}
              value={seasonId}
              onChange={(event) => {
                setSeasonId(event.target.value)
                setPage(1)
              }}
            >
              <option value="">{t('features.fundLedger.chooseSeason')}</option>
              {seasons.map((season) => (
                <option key={season.id} value={season.id}>
                  {season.name} ({season.year})
                </option>
              ))}
            </select>
            {canWrite && seasonId && (
              <Button onClick={() => setRecording(true)}>
                <Plus className="size-4" />
                {t('features.fundLedger.record')}
              </Button>
            )}
          </div>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label={t('features.fundLedger.income')} value={formatVnd(summary?.income ?? 0)} />
        <StatCard
          label={t('features.fundLedger.expense')}
          value={formatVnd(summary?.expense ?? 0)}
          tone="warn"
        />
        <StatCard
          label={t('features.fundLedger.balance')}
          value={formatVnd(summary?.balance ?? 0)}
          tone={(summary?.balance ?? 0) < 0 ? 'alert' : 'ok'}
          delta={{ dir: 'up', text: t('features.fundLedger.balanceHint', { n: summary?.entries ?? 0 }) }}
        />
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-card border border-border bg-card p-3">
        <select
          className={SELECT_CLS}
          aria-label={t('features.fundLedger.kind')}
          value={kind}
          onChange={(event) => {
            setKind(event.target.value as FundTransactionKind | '')
            setPage(1)
          }}
        >
          <option value="">{t('features.fundLedger.allKinds')}</option>
          <option value="INCOME">{t('features.fundLedger.kindIncome')}</option>
          <option value="EXPENSE">{t('features.fundLedger.kindExpense')}</option>
        </select>
        <Input
          type="date"
          className="h-9 w-auto text-xs"
          aria-label={t('features.fundLedger.from')}
          value={from}
          onChange={(event) => {
            setFrom(event.target.value)
            setPage(1)
          }}
        />
        <Input
          type="date"
          className="h-9 w-auto text-xs"
          aria-label={t('features.fundLedger.to')}
          value={to}
          onChange={(event) => {
            setTo(event.target.value)
            setPage(1)
          }}
        />
      </div>

      <div className="overflow-x-auto rounded-card border border-border bg-card">
        <table className="w-full text-sm">
          <thead className="bg-muted/60 text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-3 py-2 text-left">{t('features.fundLedger.date')}</th>
              <th className="px-3 py-2 text-left">{t('features.fundLedger.description')}</th>
              <th className="px-3 py-2 text-left">{t('features.fundLedger.paidBy')}</th>
              <th className="px-3 py-2 text-left">{t('features.fundLedger.reference')}</th>
              <th className="px-3 py-2 text-right">{t('features.fundLedger.amount')}</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody>
            {isPending ? (
              <tr>
                <td colSpan={6} className="px-3 py-6 text-center text-muted-foreground">
                  {t('common.loading')}
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-3 py-8">
                  <EmptyState text={t('features.fundLedger.empty')} />
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr
                  key={row.id}
                  className={row.isVoided ? 'opacity-50 line-through' : 'border-t border-border'}
                >
                  <td className="whitespace-nowrap px-3 py-2 tabular text-xs text-muted-foreground">
                    {viDate(row.occurredOn)}
                  </td>
                  <td className="px-3 py-2">
                    <p className="font-medium">{row.description}</p>
                    <p className="text-xs text-muted-foreground">
                      {t(`features.fundLedger.category.${row.category}`)}
                      {row.counterpartyName ? ` · ${row.counterpartyName}` : ''}
                      {row.voidReason ? ` · ${t('features.fundLedger.voidedBecause', { reason: row.voidReason })}` : ''}
                    </p>
                  </td>
                  <td className="px-3 py-2 text-xs text-muted-foreground">{row.paidByUserId.slice(0, 8)}</td>
                  <td className="px-3 py-2 text-xs tabular text-muted-foreground">
                    {row.receiptReference ?? '—'}
                  </td>
                  <td
                    className={
                      row.kind === 'INCOME'
                        ? 'whitespace-nowrap px-3 py-2 text-right tabular font-semibold text-status-successText'
                        : 'whitespace-nowrap px-3 py-2 text-right tabular font-semibold text-destructive'
                    }
                  >
                    {row.kind === 'INCOME' ? '+' : '−'}
                    {formatVnd(row.amount)}
                  </td>
                  <td className="px-3 py-2 text-right">
                    {canWrite && !row.isVoided && (
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={t('features.fundLedger.void')}
                        onClick={() => setVoiding(row)}
                      >
                        <Ban className="size-4" />
                      </Button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {info.totalPages > 1 && (
        <div className="flex items-center justify-end gap-2 text-xs text-muted-foreground">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            {t('common.previous')}
          </Button>
          <span className="tabular">
            {info.page}/{info.totalPages}
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={page >= info.totalPages}
            onClick={() => setPage(page + 1)}
          >
            {t('common.next')}
          </Button>
        </div>
      )}

      <p className="flex items-start gap-2 rounded-card border border-border bg-muted/40 px-4 py-3 text-xs text-muted-foreground">
        <Wallet className="mt-0.5 size-4 shrink-0" />
        {t('features.fundLedger.hint')}
      </p>

      {recording && seasonId && (
        <RecordDialog seasonId={seasonId} onClose={() => setRecording(false)} onDone={() => setRecording(false)} />
      )}
      {voiding && seasonId && (
        <VoidDialog seasonId={seasonId} transaction={voiding} onClose={() => setVoiding(null)} />
      )}
    </div>
  )
}

function RecordDialog({
  seasonId,
  onClose,
  onDone,
}: {
  seasonId: string
  onClose: () => void
  onDone: () => void
}) {
  const { t } = useTranslation()
  const toast = useToast()
  const { user } = useAuth()
  const record = useRecordFundTransaction()
  const { data: users = [] } = useUsers()

  const [kind, setKind] = useState<FundTransactionKind>('EXPENSE')
  const [category, setCategory] = useState<FundTransactionCategory>('PURCHASE')
  const [amount, setAmount] = useState('')
  const [occurredOn, setOccurredOn] = useState(today())
  const [paidByUserId, setPaidByUserId] = useState(user?.id ?? '')
  const [counterparty, setCounterparty] = useState('')
  const [reference, setReference] = useState('')
  const [description, setDescription] = useState('')

  const parsed = Number(amount)
  const valid = useMemo(() => {
    if (!Number.isFinite(parsed) || parsed <= 0) return false
    if (description.trim().length < 3) return false
    if (!paidByUserId) return false
    if (kind === 'EXPENSE' && reference.trim().length < 3) return false
    return true
  }, [parsed, description, paidByUserId, kind, reference])

  const submit = async () => {
    try {
      await record.mutateAsync({
        seasonId,
        kind,
        category,
        amount: parsed,
        occurredOn,
        paidByUserId,
        counterpartyName: counterparty.trim() || null,
        receiptReference: reference.trim() || null,
        description: description.trim(),
      })
      toast(t('features.fundLedger.recorded'))
      onDone()
    } catch (error) {
      toast(error instanceof Error ? error.message : t('common.error'), 'alert')
    }
  }

  return (
    <Dialog
      closeOnBackdrop={false}
      open
      onClose={onClose}
      title={t('features.fundLedger.recordTitle')}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button onClick={() => void submit()} disabled={record.isPending || !valid}>
            {t('common.save')}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label htmlFor="fund-kind">{t('features.fundLedger.kind')}</Label>
            <select
              id="fund-kind"
              className={SELECT_CLS + ' w-full'}
              value={kind}
              onChange={(event) => setKind(event.target.value as FundTransactionKind)}
            >
              <option value="INCOME">{t('features.fundLedger.kindIncome')}</option>
              <option value="EXPENSE">{t('features.fundLedger.kindExpense')}</option>
            </select>
          </div>
          <div>
            <Label htmlFor="fund-category">{t('features.fundLedger.categoryLabel')}</Label>
            <select
              id="fund-category"
              className={SELECT_CLS + ' w-full'}
              value={category}
              onChange={(event) => setCategory(event.target.value as FundTransactionCategory)}
            >
              {CATEGORIES.map((value) => (
                <option key={value} value={value}>
                  {t(`features.fundLedger.category.${value}`)}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label htmlFor="fund-amount">{t('features.fundLedger.amount')}</Label>
            <MoneyInput
              id="fund-amount"
              ariaLabel={t('features.fundLedger.amount')}
              value={amount}
              onChange={setAmount}
              showFormatted
            />
          </div>
          <div>
            <Label htmlFor="fund-date">{t('features.fundLedger.date')}</Label>
            <Input
              id="fund-date"
              type="date"
              value={occurredOn}
              max={today()}
              onChange={(event) => setOccurredOn(event.target.value)}
            />
          </div>
        </div>

        <div>
          <Label htmlFor="fund-paid-by">{t('features.fundLedger.paidBy')}</Label>
          <select
            id="fund-paid-by"
            className={SELECT_CLS + ' w-full'}
            value={paidByUserId}
            onChange={(event) => setPaidByUserId(event.target.value)}
          >
            <option value="">{t('common.selectPlaceholder')}</option>
            {users.map((member) => (
              <option key={member.id} value={member.id}>
                {member.name}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label htmlFor="fund-counterparty">{t('features.fundLedger.counterparty')}</Label>
            <Input
              id="fund-counterparty"
              value={counterparty}
              onChange={(event) => setCounterparty(event.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="fund-reference">{t('features.fundLedger.reference')}</Label>
            <Input
              id="fund-reference"
              value={reference}
              onChange={(event) => setReference(event.target.value)}
              placeholder="PC-014"
            />
          </div>
        </div>

        <div>
          <Label htmlFor="fund-description">{t('features.fundLedger.description')}</Label>
          <Textarea
            id="fund-description"
            rows={2}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        </div>
        <p className="text-xs text-muted-foreground">{t('features.fundLedger.recordHint')}</p>
      </div>
    </Dialog>
  )
}

function VoidDialog({
  seasonId,
  transaction,
  onClose,
}: {
  seasonId: string
  transaction: FundTransactionDto
  onClose: () => void
}) {
  const { t } = useTranslation()
  const toast = useToast()
  const voidTransaction = useVoidFundTransaction()
  const [reason, setReason] = useState('')
  const tooShort = reason.trim().length < 10

  const submit = async () => {
    try {
      await voidTransaction.mutateAsync({ seasonId, transactionId: transaction.id, reason: reason.trim() })
      toast(t('features.fundLedger.voided'))
      onClose()
    } catch (error) {
      toast(error instanceof Error ? error.message : t('common.error'), 'alert')
    }
  }

  return (
    <Dialog
      closeOnBackdrop={false}
      open
      onClose={onClose}
      title={t('features.fundLedger.voidTitle')}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button
            variant="destructive"
            onClick={() => void submit()}
            disabled={voidTransaction.isPending || tooShort}
          >
            {t('features.fundLedger.void')}
          </Button>
        </>
      }
    >
      <div className="space-y-2">
        <p className="text-sm text-muted-foreground">
          {transaction.description} · {formatVnd(transaction.amount)}
        </p>
        <Label htmlFor="fund-void-reason">{t('features.fundLedger.voidReason')}</Label>
        <Textarea
          id="fund-void-reason"
          rows={3}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
        />
        {tooShort && <p className="text-xs text-destructive">{t('features.fundLedger.voidTooShort')}</p>}
      </div>
    </Dialog>
  )
}
