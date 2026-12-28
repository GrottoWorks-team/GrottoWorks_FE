// Tất toán cuối mùa (P1-2, 01/12/2026): BE chặn /archive khi mùa COMPLETED chưa được
// xác nhận tất toán, vì ARCHIVED làm mọi service chỉ-đọc. Dialog này liệt kê các việc
// cuối mùa còn mở (kiểm kê chưa duyệt, phiếu trả chưa nhận, đồ mượn chưa trả, bản chi thu
// chưa công bố) rồi cho xác nhận tất toán → lưu trữ.
import { useTranslation } from 'react-i18next'
import { CircleCheck, CircleX, Loader2 } from 'lucide-react'
import { Dialog } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { useToast } from '@/components/ui/toast'
import { useStocktakes } from '@/features/stocktake/api'
import { useParishReturns } from '@/features/warehouse/returnsApi'
import { useBorrowedItems } from '@/features/borrowed/api'
import { useFinanceStatement } from '@/features/finance/statementApi'
import { viDate } from '@/lib/format'
import type { Season } from '@/types'
import { useArchiveSeason, useSettleSeason } from '../api'

interface CheckLine {
  key: string
  label: string
  open: number
  known: boolean
}

export function SeasonSettleDialog({ season, onClose }: { season: Season; onClose: () => void }) {
  const { t } = useTranslation()
  const toast = useToast()
  const settle = useSettleSeason()
  const archive = useArchiveSeason()
  // The open dialog still receives the list's pre-settlement snapshot.
  const currentSeason = settle.data?.id === season.id ? settle.data : season

  const draftStocktakes = useStocktakes({ seasonId: season.id, status: 'DRAFT', size: 100 })
  const submittedStocktakes = useStocktakes({ seasonId: season.id, status: 'SUBMITTED', size: 100 })
  const inTransitReturns = useParishReturns({ seasonId: season.id, status: 'IN_TRANSIT', size: 100 })
  const issuedItems = useBorrowedItems('ISSUED')
  const inUseItems = useBorrowedItems('IN_USE')
  const statement = useFinanceStatement(season.id)

  const stocktakeOpen =
    (draftStocktakes.data?.page.totalItems ?? 0) + (submittedStocktakes.data?.page.totalItems ?? 0)
  const borrowedOpen = (issuedItems.data?.length ?? 0) + (inUseItems.data?.length ?? 0)
  const statementPublished = statement.data?.status === 'PUBLISHED'

  const checks: CheckLine[] = [
    {
      key: 'stocktake',
      label: t('features.season.settle.stocktake'),
      open: stocktakeOpen,
      known: !draftStocktakes.isError && !submittedStocktakes.isError,
    },
    {
      key: 'returns',
      label: t('features.season.settle.returns'),
      open: inTransitReturns.data?.page.totalItems ?? 0,
      known: !inTransitReturns.isError,
    },
    {
      key: 'borrowed',
      label: t('features.season.settle.borrowed'),
      open: borrowedOpen,
      known: !issuedItems.isError && !inUseItems.isError,
    },
    {
      key: 'statement',
      label: t('features.season.settle.statement'),
      open: statementPublished ? 0 : 1,
      known: !statement.isError,
    },
  ]

  // Query lỗi (service tắt) thì bỏ qua dòng đó: không để lỗi mạng chặn việc tất toán.
  const blockers = checks.filter((c) => c.known && c.open > 0)
  const loading =
    draftStocktakes.isPending || submittedStocktakes.isPending || inTransitReturns.isPending
  const settled = Boolean(currentSeason.settledAt)

  const onSettle = async () => {
    try {
      await settle.mutateAsync({ id: season.id, version: season.version })
      toast(t('features.season.settle.done'))
    } catch (error) {
      toast(error instanceof Error ? error.message : t('common.error'), 'alert')
    }
  }

  const onArchive = async () => {
    try {
      await archive.mutateAsync({ id: currentSeason.id, version: currentSeason.version })
      toast(t('features.season.archived', { year: season.year }))
      onClose()
    } catch (error) {
      toast(error instanceof Error ? error.message : t('common.error'), 'alert')
    }
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title={t('features.season.settle.title', { year: season.year })}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            {t('common.close')}
          </Button>
          {settled ? (
            <Button onClick={() => void onArchive()} disabled={archive.isPending}>
              {t('features.season.archive')}
            </Button>
          ) : (
            <Button
              onClick={() => void onSettle()}
              disabled={settle.isPending || loading || blockers.length > 0}
            >
              {t('features.season.settle.confirm')}
            </Button>
          )}
        </>
      }
    >
      <div className="space-y-3 text-sm">
        <p className="text-muted-foreground">{t('features.season.settle.hint')}</p>

        {loading ? (
          <p className="flex items-center gap-2 text-muted-foreground">
            <Loader2 className="size-4 animate-spin" />
            {t('common.loading')}
          </p>
        ) : (
          <ul className="space-y-2">
            {checks.map((check) => {
              const ok = !check.known || check.open === 0
              return (
                <li key={check.key} className="flex items-start gap-2">
                  {ok ? (
                    <CircleCheck className="mt-0.5 size-4 shrink-0 text-status-successText" />
                  ) : (
                    <CircleX className="mt-0.5 size-4 shrink-0 text-destructive" />
                  )}
                  <span className={ok ? '' : 'font-medium text-destructive'}>
                    {check.label}
                    {!check.known
                      ? ` — ${t('features.season.settle.unknown')}`
                      : check.open > 0
                        ? ` — ${t('features.season.settle.openCount', { n: check.open })}`
                        : ''}
                  </span>
                </li>
              )
            })}
          </ul>
        )}

        {settled && (
          <p className="rounded-md border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
            {t('features.season.settle.settledAt', { date: viDate(currentSeason.settledAt ?? '') })}
          </p>
        )}

        {!settled && blockers.length > 0 && (
          <p className="text-xs text-muted-foreground">{t('features.season.settle.blockedHint')}</p>
        )}
        {!settled && blockers.length === 0 && !loading && (
          <p className="text-xs text-muted-foreground">{t('features.season.settle.readyHint')}</p>
        )}

        <p className="rounded-md border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
          {t('features.season.archiveConfirm', { year: season.year })}
        </p>
      </div>
    </Dialog>
  )
}
