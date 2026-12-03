// Xem bản công bố chi thu của mùa (LEADER/MO) — chỉ đọc, lấy bản đã công bố.
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { PageHeader } from '@/components/shared/PageHeader'
import { useSeasons } from '@/features/season/api'
import { useSeasonContext } from '@/features/season/season-context'
import { FinanceStatementCard } from '../components/FinanceStatementCard'

const SELECT_CLS =
  'flex h-9 rounded-md border border-border bg-card px-2.5 py-1 text-xs text-foreground transition-colors focus-visible:outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30'

export default function FinanceStatementPage() {
  const { t } = useTranslation()
  const { seasonId: headerSeasonId } = useSeasonContext()
  const { data: seasons = [] } = useSeasons()
  const [seasonId, setSeasonId] = useState(headerSeasonId ?? '')

  useEffect(() => {
    if (headerSeasonId) setSeasonId((current) => current || headerSeasonId)
  }, [headerSeasonId])

  useEffect(() => {
    if (seasonId) return
    const fallback = seasons.find((season) => season.status === 'ACTIVE') ?? seasons[0]
    if (fallback) setSeasonId(fallback.id)
  }, [seasonId, seasons])

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('features.finance.statement.title')}
        sub={t('features.finance.statement.sub')}
        actions={
          <select className={SELECT_CLS} value={seasonId} onChange={(event) => setSeasonId(event.target.value)}>
            <option value="">{t('features.finance.statement.chooseSeason')}</option>
            {seasons.map((season) => (
              <option key={season.id} value={season.id}>
                {season.name} ({season.year})
              </option>
            ))}
          </select>
        }
      />

      <div className="rounded-card border border-border bg-card p-4">
        {seasonId ? (
          <FinanceStatementCard seasonId={seasonId} canManage={false} />
        ) : (
          <p className="text-sm text-muted-foreground">{t('features.finance.statement.chooseSeasonHint')}</p>
        )}
      </div>
    </div>
  )
}
