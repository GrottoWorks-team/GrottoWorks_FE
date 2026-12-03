// Thẻ quyết toán mùa: số liệu thu/chi đã chốt (hoặc bản xem trước) + nút chốt số / công bố.
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AlertCircle, BadgeCheck, FileLock2, Save } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/shared/ConfirmDialog'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { useToast } from '@/components/ui/toast'
import { ApiError } from '@/lib/api'
import { formatVnd, viDateTime } from '@/lib/format'
import {
  useFinanceStatement,
  usePublishFinanceStatement,
  usePublishedFinanceStatement,
  useSaveFinanceDraft,
  type FinanceStatementDto,
} from '../statementApi'

function MoneyRow({ label, value, tone }: { label: string; value: number; tone?: 'in' | 'out' | 'net' }) {
  const color =
    tone === 'in' ? 'text-emerald-600' : tone === 'out' ? 'text-destructive' : 'text-foreground'
  return (
    <div className="flex items-center justify-between gap-3 border-b border-border/60 py-2 last:border-0">
      <span className="text-sm text-muted-foreground">{label}</span>
      <span className={`tabular text-sm font-semibold ${color}`}>{formatVnd(value)}</span>
    </div>
  )
}

function StatementBody({ statement, canManage }: { statement: FinanceStatementDto; canManage: boolean }) {
  const { t } = useTranslation()
  const toast = useToast()
  const save = useSaveFinanceDraft()
  const publish = usePublishFinanceStatement()
  const [note, setNote] = useState(statement.note ?? '')
  const [confirmOpen, setConfirmOpen] = useState(false)

  useEffect(() => {
    setNote(statement.note ?? '')
  }, [statement.note, statement.id])

  const published = statement.status === 'PUBLISHED'

  const onSave = async () => {
    try {
      await save.mutateAsync({ seasonId: statement.seasonId, note: note.trim() || null })
      toast(t('features.finance.statement.saved'))
    } catch (error) {
      toast(error instanceof Error ? error.message : t('common.error'), 'alert')
    }
  }

  const onPublish = async () => {
    try {
      await publish.mutateAsync({ seasonId: statement.seasonId })
      toast(t('features.finance.statement.published'))
      setConfirmOpen(false)
    } catch (error) {
      toast(error instanceof Error ? error.message : t('common.error'), 'alert')
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <span
          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
            published
              ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
              : 'border-border bg-muted text-muted-foreground'
          }`}
        >
          {published ? <BadgeCheck className="size-3.5" /> : <FileLock2 className="size-3.5" />}
          {t(`features.finance.statement.status.${statement.status}`)}
        </span>
        {statement.isPreview && (
          <span className="text-xs text-muted-foreground">{t('features.finance.statement.preview')}</span>
        )}
        {published && statement.publishedAt && (
          <span className="text-xs text-muted-foreground">
            {t('features.finance.statement.publishedAt', { at: viDateTime(statement.publishedAt) })}
          </span>
        )}
      </div>

      <div className="rounded-md border border-border bg-muted/20 px-3 py-1">
        <MoneyRow label={t('features.finance.statement.moneyIn')} value={statement.moneyIn} tone="in" />
        <MoneyRow label={t('features.finance.statement.purchaseCost')} value={statement.purchaseCost} tone="out" />
        <MoneyRow label={t('features.finance.statement.selfPurchaseCost')} value={statement.selfPurchaseCost} tone="out" />
        <MoneyRow
          label={t('features.finance.statement.parishPurchaseCost')}
          value={statement.parishPurchaseCost}
          tone="out"
        />
        <MoneyRow label={t('features.finance.statement.netAmount')} value={statement.netAmount} tone="net" />
      </div>

      {/* P1-5: số dư quỹ thật (từ sổ quỹ) — khác với “còn lại” theo chứng từ giao hàng ở trên. */}
      <div className="rounded-md border border-border bg-muted/20 px-3 py-1">
        <MoneyRow label={t('features.finance.statement.fundIncome')} value={statement.fundIncome} tone="in" />
        <MoneyRow label={t('features.finance.statement.fundExpense')} value={statement.fundExpense} tone="out" />
        <MoneyRow
          label={t('features.finance.statement.fundBalance')}
          value={statement.fundBalance}
          tone="net"
        />
      </div>

      {canManage ? (
        <div className="space-y-2">
          <Label htmlFor="statement-note">{t('features.finance.statement.note')}</Label>
          <Textarea
            id="statement-note"
            rows={2}
            value={note}
            disabled={published}
            onChange={(event) => setNote(event.target.value)}
            placeholder={t('features.finance.statement.notePlaceholder')}
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => void onSave()} disabled={published || save.isPending}>
              <Save className="size-3.5" />
              {t('features.finance.statement.saveDraft')}
            </Button>
            <Button size="sm" onClick={() => setConfirmOpen(true)} disabled={published || publish.isPending}>
              <BadgeCheck className="size-3.5" />
              {t('features.finance.statement.publish')}
            </Button>
            {published && (
              <span className="text-xs text-muted-foreground">{t('features.finance.statement.publishedHint')}</span>
            )}
          </div>
        </div>
      ) : (
        statement.note && <p className="text-xs text-muted-foreground">{statement.note}</p>
      )}

      <ConfirmDialog
        open={confirmOpen}
        title={t('features.finance.statement.confirmTitle')}
        description={t('features.finance.statement.confirmBody')}
        confirmLabel={t('features.finance.statement.publish')}
        onConfirm={() => void onPublish()}
        onClose={() => setConfirmOpen(false)}
      />
    </div>
  )
}

export function FinanceStatementCard({ seasonId, canManage }: { seasonId: string; canManage: boolean }) {
  const { t } = useTranslation()
  const current = useFinanceStatement(seasonId, canManage)
  const published = usePublishedFinanceStatement(seasonId, !canManage)
  const query = canManage ? current : published

  if (query.isPending) {
    return <p className="text-sm text-muted-foreground">{t('common.loading')}</p>
  }

  if (query.isError) {
    const notFound = !canManage && query.error instanceof ApiError && query.error.status === 404
    if (notFound) {
      return <p className="text-sm text-muted-foreground">{t('features.finance.statement.notPublished')}</p>
    }

    return (
      <p className="flex items-center gap-2 text-sm text-destructive">
        <AlertCircle className="size-4" />
        {t('features.finance.statement.loadError')}
      </p>
    )
  }

  return <StatementBody statement={query.data} canManage={canManage} />
}
