// Báo cáo (/community/reports) — BE Reporting `/api/v1/reports/{type}`.
// ReportDataDto trả columns + rows + totals + notes nên trang render động,
// không còn gộp 6 endpoint legacy.
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Download, FileSpreadsheet } from 'lucide-react'
import { PageHeader } from '@/components/shared/PageHeader'
import { EmptyState } from '@/components/shared/EmptyState'
import { ErrorState } from '@/components/shared/ErrorState'
import { DetailDialog } from '@/components/shared/DetailDialog'
import { CLICKABLE_ROW, rowActivation } from '@/components/shared/rowActivation'
import { Button } from '@/components/ui/button'
import { InlineAlert } from '@/components/ui/inline-alert'
import { useToast } from '@/components/ui/toast'
import { useScopedAreas } from '@/features/areas/api'
import { useSeasons } from '@/features/season/api'
import { exportCsv } from '@/lib/csv'
import { ApiError } from '@/lib/api'
import i18n from '@/lib/i18n'
import { formatVnd, viDateTime } from '@/lib/format'
import { cn } from '@/lib/utils'
import {
  downloadReportExport,
  useCreateReportExport,
  useReportData,
  useReportExportJob,
  type ReportData,
  type ReportType,
} from '../api'
import { useSeasonRecognition } from '@/features/recognition/api'
import { BarRows, ChartCard, KpiStrip, PercentRing, type KpiDatum, type RowDatum } from '@/features/dashboards/components/Charts'

const TYPES: ReportType[] = [
  'TASKS',
  'MATERIALS',
  'PURCHASES',
  'CONTRIBUTIONS',
  'ATTENDANCE',
  'READINESS',
  'FINANCE',
]

function humanizeEnum(value: string): string {
  const spaced = value.replace(/_/g, ' ').toLowerCase()
  return spaced.charAt(0).toUpperCase() + spaced.slice(1)
}

/** Dịch trạng thái/loại sang nhãn dễ đọc; ID dài chỉ hiện 8 ký tự đầu. */
const ID_KEYS = new Set(['purchaseRequestId', 'donorId', 'volunteerUserId', 'recordedBy', 'paidByUserId'])
const ENUM_BASE: Record<string, string> = {
  status: 'status',
  type: 'features.reports.typeValue',
  kind: 'features.reports.kindValue',
  category: 'features.fundLedger.category',
  donationType: 'features.reports.donationTypeValue',
  hasAccount: 'features.reports.boolValue',
}

function formatValue(value: unknown, key?: string): string {
  if (value === null || value === undefined || value === '') return '—'
  if (typeof value === 'boolean') return i18n.t(value ? 'features.reports.boolYes' : 'features.reports.boolNo')
  if (typeof value === 'number') return value.toLocaleString(i18n.language === 'en' ? 'en-US' : 'vi-VN')
  if (typeof value === 'string') {
    if (key && ID_KEYS.has(key)) return `#${value.slice(0, 8)}`
    if (key && ENUM_BASE[key]) {
      return i18n.t(`${ENUM_BASE[key]}.${value}`, { defaultValue: humanizeEnum(value) })
    }
    return value
  }
  return String(value)
}

function toNonNegNum(value: unknown): number {
  const num = Number(value ?? 0)
  return Number.isFinite(num) && num > 0 ? num : 0
}

function formatNumber(value: number): string {
  return value.toLocaleString(i18n.language === 'en' ? 'en-US' : 'vi-VN')
}

function formatHours(value: number): string {
  return value.toLocaleString(i18n.language === 'en' ? 'en-US' : 'vi-VN', {
    maximumFractionDigits: 1,
  })
}

function compactVnd(value: number, t: (key: string, opts?: Record<string, unknown>) => string): string {
  if (value >= 1_000_000_000) {
    return t('features.dashboards.compactBillion', { n: Math.round(value / 1_000_000_000) })
  }
  if (value >= 1_000_000) {
    return t('features.dashboards.compactMillion', { n: Math.round(value / 1_000_000) })
  }
  if (value >= 1_000) {
    return t('features.dashboards.compactThousand', { n: Math.round(value / 1_000) })
  }
  return String(Math.round(value))
}

function aggregateTopVolunteers(rows: Record<string, unknown>[]) {
  const byVolunteer = new Map<string, { label: string; hours: number; sessions: number }>()
  for (const row of rows) {
    const rawId = typeof row.volunteerUserId === 'string' ? row.volunteerUserId.trim() : ''
    const rawName = typeof row.volunteer === 'string' ? row.volunteer.trim() : ''
    const key = rawId || rawName
    if (!key) continue
    const label = rawName || rawId.slice(0, 8)
    const current = byVolunteer.get(key) ?? { label, hours: 0, sessions: 0 }
    current.hours += toNonNegNum(row.approvedHours)
    current.sessions += toNonNegNum(row.sessions)
    byVolunteer.set(key, current)
  }
  return [...byVolunteer.values()]
    .sort((a, b) => b.hours - a.hours || a.label.localeCompare(b.label))
    .slice(0, 5)
}

interface ReportChartConfig {
  sectionId: string
  kpiId: string
  kpiColumns: number
  kpis: KpiDatum[]
  mainCard?: {
    id: string
    title: string
    sub?: string
    legend?: { label: string; color: string }[]
    rows: RowDatum[]
    max?: number
    ariaLabel: string
  }
  sideCard?: {
    id: string
    title: string
    sub?: string
    percent: number
    ringLabel: string
    legendLayout: 'stack' | 'rows'
    legend: { label: string; value: string; tone: 'dark' | 'light' | 'gold' }[]
    ariaLabel: string
  }
}

function buildReportChartConfig(
  data: ReportData,
  seasonName: string,
  t: (key: string, opts?: Record<string, unknown>) => string,
): ReportChartConfig {
  const totals = data.totals as Record<string, unknown> | undefined

  switch (data.reportType) {
    case 'TASKS': {
      const totalTasks = toNonNegNum(totals?.tasks)
      const doneTasks = toNonNegNum(totals?.completed)
      const overdueTasks = toNonNegNum(totals?.overdue)
      const openTasks = Math.max(0, totalTasks - doneTasks)
      const completionPercent = totalTasks ? (doneTasks / totalTasks) * 100 : 0
      return {
        sectionId: 'report-charts-tasks',
        kpiId: 'report-chart-tasks-kpi',
        kpiColumns: 4,
        kpis: [
          {
            label: t('features.dashboards.kpiTasksInSeason'),
            value: formatNumber(totalTasks),
            hint: t('features.dashboards.kpiAllAreas'),
          },
          {
            label: t('features.dashboards.kpiTasksDone'),
            value: formatNumber(doneTasks),
            hint: t('features.dashboards.kpiProgressSeason', { n: Math.round(completionPercent) }),
          },
          {
            label: t('features.dashboards.kpiTasksOpen'),
            value: formatNumber(openTasks),
            hint: t('features.dashboards.kpiWaiting'),
          },
          {
            label: t('features.dashboards.kpiTasksOverdue'),
            value: formatNumber(overdueTasks),
            hint: overdueTasks ? t('features.dashboards.kpiNeedHandle') : t('features.dashboards.kpiNoLate'),
            tone: overdueTasks ? 'danger' : undefined,
          },
        ],
        mainCard: {
          id: 'report-chart-task-status',
          title: t('features.dashboards.chartTaskStatusCardTitle'),
          sub: t('features.dashboards.chartTaskStatusCardSub', {
            n: totalTasks,
            done: doneTasks,
            season: seasonName,
          }),
          legend: [
            { label: t('status.COMPLETED'), color: '#1B6B45' },
            { label: t('status.OPEN'), color: '#E9B949' },
            { label: t('status.OVERDUE'), color: '#A33F37' },
          ],
          max: totalTasks,
          ariaLabel: t('features.dashboards.chartTaskStatusCardTitle'),
          rows: [
            {
              label: t('features.dashboards.rowOpenStatus'),
              sub: t('features.dashboards.remainingOf', { left: openTasks, total: totalTasks }),
              value: openTasks,
              tone: 'gold',
            },
            {
              label: t('features.dashboards.rowDoneStatus'),
              sub: t('features.reports.doneOfTotal', { done: doneTasks, total: totalTasks }),
              value: doneTasks,
              tone: 'accent',
            },
            {
              label: t('features.dashboards.rowOverdueStatus'),
              sub: t('features.dashboards.remainingOf', {
                left: Math.max(0, totalTasks - overdueTasks),
                total: totalTasks,
              }),
              value: overdueTasks,
              tone: 'muted',
            },
          ],
        },
        sideCard: {
          id: 'report-chart-completion',
          title: t('features.dashboards.chartCompletionTitle'),
          sub: t('features.dashboards.chartTaskCountSub', { n: totalTasks }),
          percent: completionPercent,
          ringLabel: t('features.dashboards.ringCompleted'),
          legendLayout: 'rows',
          ariaLabel: t('features.dashboards.chartCompletionTitle'),
          legend: [
            { label: t('status.COMPLETED'), value: formatNumber(doneTasks), tone: 'dark' },
            { label: t('status.OPEN'), value: formatNumber(openTasks), tone: 'light' },
            { label: t('status.OVERDUE'), value: formatNumber(overdueTasks), tone: 'gold' },
          ],
        },
      }
    }

    case 'MATERIALS': {
      const lines = toNonNegNum(totals?.lines)
      const linesWithShortage = toNonNegNum(totals?.linesWithShortage)
      const parishLines = toNonNegNum(totals?.parishLines)
      const sufficientLines = Math.max(0, lines - linesWithShortage)
      const sufficiencyPercent = lines > 0 ? (sufficientLines / lines) * 100 : 0
      return {
        sectionId: 'report-charts-materials',
        kpiId: 'report-chart-materials-kpi',
        kpiColumns: 3,
        kpis: [
          {
            label: t('features.reports.kpiMaterialsLines'),
            value: formatNumber(lines),
            hint: t('features.reports.kpiMaterialsLinesHint'),
          },
          {
            label: t('features.reports.kpiMaterialsShort'),
            value: formatNumber(linesWithShortage),
            hint: linesWithShortage
              ? t('features.reports.kpiMaterialsShortHint')
              : t('features.reports.kpiMaterialsEnoughHint'),
            tone: linesWithShortage ? 'danger' : undefined,
          },
          {
            label: t('features.reports.kpiMaterialsParish'),
            value: formatNumber(parishLines),
            hint: t('features.reports.kpiMaterialsParishHint'),
          },
        ],
        sideCard: {
          id: 'report-chart-materials-sufficiency',
          title: t('features.reports.chartMaterialsSufficiencyTitle'),
          sub: t('features.reports.chartMaterialsSufficiencySub', {
            sufficient: sufficientLines,
            total: lines,
          }),
          percent: sufficiencyPercent,
          ringLabel: t('features.reports.ringSufficient'),
          legendLayout: 'rows',
          ariaLabel: t('features.reports.chartMaterialsSufficiencyTitle'),
          legend: [
            { label: t('features.reports.legendSufficient'), value: formatNumber(sufficientLines), tone: 'dark' },
            { label: t('features.reports.legendShortage'), value: formatNumber(linesWithShortage), tone: 'gold' },
          ],
        },
      }
    }

    case 'PURCHASES': {
      // 07/12/2026: không còn purchase request / dự toán — chỉ các phiếu chi mua vật tư đã ghi sổ quỹ.
      const receipts = toNonNegNum(totals?.receipts)
      const paidAmount = toNonNegNum(totals?.paidAmount)
      const average = receipts > 0 ? Math.round(paidAmount / receipts) : 0
      return {
        sectionId: 'report-charts-purchases',
        kpiId: 'report-chart-purchases-kpi',
        kpiColumns: 3,
        kpis: [
          {
            label: t('features.reports.kpiPurchaseReceipts', { defaultValue: 'Phiếu chi mua vật tư' }),
            value: formatNumber(receipts),
            hint: t('features.reports.kpiPurchaseReceiptsHint', {
              defaultValue: 'Phiếu nhập kho tổng hoặc hoàn tiền vật tư tự mua',
            }),
          },
          {
            label: t('features.reports.kpiPurchasePaid', { defaultValue: 'Tổng tiền đã chi' }),
            value: compactVnd(paidAmount, t),
            hint: formatVnd(paidAmount),
          },
          {
            label: t('features.reports.kpiPurchaseAverage', { defaultValue: 'Bình quân mỗi phiếu' }),
            value: compactVnd(average, t),
            hint: formatVnd(average),
          },
        ],
      }
    }

    case 'CONTRIBUTIONS': {
      const donations = toNonNegNum(totals?.donations)
      const openPledges = toNonNegNum(totals?.openPledges)
      const receivedMoney = toNonNegNum(totals?.receivedMoney)
      const receivedUsableQuantity = toNonNegNum(totals?.receivedUsableQuantity)
      return {
        sectionId: 'report-charts-contributions',
        kpiId: 'report-chart-contributions-kpi',
        kpiColumns: 4,
        kpis: [
          {
            label: t('features.reports.kpiContributionsDonations'),
            value: formatNumber(donations),
            hint: t('features.reports.kpiContributionsDonationsHint'),
          },
          {
            label: t('features.reports.kpiContributionsOpenPledges'),
            value: formatNumber(openPledges),
            hint: openPledges
              ? t('features.reports.kpiContributionsOpenPledgesHint')
              : t('features.reports.kpiContributionsNoPledgesHint'),
            tone: openPledges ? 'warn' : undefined,
          },
          {
            label: t('features.reports.kpiContributionsMoney'),
            value: compactVnd(receivedMoney, t),
            hint: formatVnd(receivedMoney),
          },
          {
            label: t('features.reports.kpiContributionsUsableQty'),
            value: formatNumber(receivedUsableQuantity),
            hint: t('features.reports.kpiContributionsQtyHint'),
          },
        ],
      }
    }

    case 'ATTENDANCE': {
      const volunteers = toNonNegNum(totals?.volunteers)
      const sessions = toNonNegNum(totals?.sessions)
      const approvedHours = toNonNegNum(totals?.approvedHours)
      const topVolunteers = aggregateTopVolunteers(data.rows)
      return {
        sectionId: 'report-charts-attendance',
        kpiId: 'report-chart-attendance-kpi',
        kpiColumns: 3,
        kpis: [
          {
            label: t('features.reports.kpiAttendanceVolunteers'),
            value: formatNumber(volunteers),
            hint: t('features.reports.kpiAttendanceVolunteersHint'),
          },
          {
            label: t('features.reports.kpiAttendanceSessions'),
            value: formatNumber(sessions),
            hint: t('features.reports.kpiAttendanceSessionsHint'),
          },
          {
            label: t('features.reports.kpiAttendanceHours'),
            value: t('features.reports.hoursValue', { n: formatHours(approvedHours) }),
            hint: t('features.reports.kpiAttendanceHoursHint'),
          },
        ],
        mainCard: {
          id: 'report-chart-attendance-top',
          title: t('features.reports.chartAttendanceTopTitle'),
          sub: t('features.reports.chartAttendanceTopSub', {
            shown: topVolunteers.length,
            total: volunteers,
          }),
          ariaLabel: t('features.reports.chartAttendanceTopTitle'),
          rows: topVolunteers.map((item, index) => ({
            label: item.label,
            sub: t('features.reports.attendanceSessionsSub', { count: item.sessions }),
            value: item.hours,
            display: t('features.reports.hoursValue', { n: formatHours(item.hours) }),
            tone: index === 0 ? 'accent' : 'base',
          })),
        },
      }
    }

    case 'FINANCE': {
      // Báo cáo quyết toán: chỉ KPI (bảng bên dưới đã chi tiết từng dòng của quyết toán).
      const moneyIn = toNonNegNum(totals?.moneyIn)
      const selfPurchaseCost = toNonNegNum(totals?.selfPurchaseCost)
      const parishPurchaseCost = toNonNegNum(totals?.parishPurchaseCost)
      const netAmount = toNonNegNum(totals?.netAmount)
      return {
        sectionId: 'report-charts-finance',
        kpiId: 'report-chart-finance-kpi',
        kpiColumns: 4,
        kpis: [
          {
            label: t('features.finance.statement.moneyIn'),
            value: compactVnd(moneyIn, t),
            hint: formatVnd(moneyIn),
          },
          {
            label: t('features.finance.statement.selfPurchaseCost'),
            value: compactVnd(selfPurchaseCost, t),
            hint: formatVnd(selfPurchaseCost),
          },
          {
            label: t('features.finance.statement.parishPurchaseCost'),
            value: compactVnd(parishPurchaseCost, t),
            hint: formatVnd(parishPurchaseCost),
          },
          {
            label: t('features.finance.statement.netAmount'),
            value: compactVnd(netAmount, t),
            hint: formatVnd(netAmount),
          },
        ],
      }
    }

    case 'READINESS': {
      const workAreas = toNonNegNum(totals?.workAreas)
      const ready = toNonNegNum(totals?.ready)
      const needsCorrection = toNonNegNum(totals?.needsCorrection)
      const failedMandatoryItems = toNonNegNum(totals?.failedMandatoryItems)
      const pendingAreas = Math.max(0, workAreas - ready - needsCorrection)
      const readinessPercent = workAreas > 0 ? (ready / workAreas) * 100 : 0
      return {
        sectionId: 'report-charts-readiness',
        kpiId: 'report-chart-readiness-kpi',
        kpiColumns: 3,
        kpis: [
          {
            label: t('features.reports.kpiReadinessAreas'),
            value: formatNumber(workAreas),
            hint: t('features.reports.kpiReadinessAreasHint'),
          },
          {
            label: t('features.reports.kpiReadinessReady'),
            value: formatNumber(ready),
            hint: t('features.reports.kpiReadinessReadyHint', { n: Math.round(readinessPercent) }),
          },
          {
            label: t('features.reports.kpiReadinessCorrection'),
            value: formatNumber(needsCorrection),
            hint: failedMandatoryItems
              ? t('features.reports.kpiReadinessFailedHint', { n: failedMandatoryItems })
              : t('features.reports.kpiReadinessNoFailedHint'),
            tone: needsCorrection || failedMandatoryItems ? 'danger' : undefined,
          },
        ],
        sideCard: {
          id: 'report-chart-readiness-ratio',
          title: t('features.reports.chartReadinessTitle'),
          sub: t('features.reports.chartReadinessSub', { ready, total: workAreas }),
          percent: readinessPercent,
          ringLabel: t('features.reports.ringReady'),
          legendLayout: 'rows',
          ariaLabel: t('features.reports.chartReadinessTitle'),
          legend: [
            { label: t('features.reports.legendReady'), value: formatNumber(ready), tone: 'dark' },
            { label: t('features.reports.legendNeedsCorrection'), value: formatNumber(needsCorrection), tone: 'gold' },
            { label: t('features.reports.legendOtherAreas'), value: formatNumber(pendingAreas), tone: 'light' },
          ],
        },
      }
    }
  }
}

export default function ReportPage() {
  const { t } = useTranslation()
  const toast = useToast()
  const { data: seasons = [] } = useSeasons()
  const { data: areas = [] } = useScopedAreas()

  const [seasonId, setSeasonId] = useState('')
  const [areaId, setAreaId] = useState('')
  const [type, setType] = useState<ReportType>('TASKS')
  const [detailRow, setDetailRow] = useState<Record<string, unknown> | null>(null)

  const selectedSeason = seasonId || seasons[0]?.id || ''
  const { data, isPending, isError, refetch } = useReportData({
    type,
    seasonId: selectedSeason,
    workAreaId: areaId || undefined,
  })

  const rows = useMemo(() => data?.rows ?? [], [data])

  const selectedSeasonName = seasons.find((s) => s.id === selectedSeason)?.name ?? '—'
  const chartConfig = useMemo(
    () => (data ? buildReportChartConfig(data, selectedSeasonName, t) : null),
    [data, selectedSeasonName, t],
  )

  const [jobId, setJobId] = useState<string | undefined>(() => {
    try {
      return sessionStorage.getItem('grotto-report-job') ?? undefined
    } catch {
      return undefined
    }
  })
  const [jobError, setJobError] = useState<string | null>(null)
  const createExport = useCreateReportExport()
  const { data: job, refetch: refetchJob } = useReportExportJob(jobId)
  const { data: recognition } = useSeasonRecognition(selectedSeason)

  // F-27: job chạy ở BE — giữ jobId qua điều hướng để rời trang vẫn xem lại được.
  useEffect(() => {
    try {
      if (jobId) sessionStorage.setItem('grotto-report-job', jobId)
      else sessionStorage.removeItem('grotto-report-job')
    } catch {
      // trình duyệt chặn storage → chỉ mất khả năng theo dõi sau khi rời trang
    }
  }, [jobId])

  // BE giới hạn 3 request/phút cho system-jobs → hỏi lại mỗi 25 giây khi còn chạy.
  useEffect(() => {
    if (!jobId) return
    const timer = setInterval(() => void refetchJob(), 25_000)
    return () => clearInterval(timer)
  }, [jobId, refetchJob])

  const onExport = () => {
    if (!data) return
    exportCsv(
      `grottoworks-bao-cao-${type.toLowerCase()}.csv`,
      rows.map((row) => {
        const line: Record<string, string> = {}
        for (const column of data.columns) line[column.label] = formatValue(row[column.key])
        return line
      }),
    )
    toast(t('features.reports.exported', { label: t(`features.reports.type.${type}`) }))
  }

  // Xuất bất đồng bộ của BE: tạo job → poll trạng thái → tải tệp khi xong.
  useEffect(() => {
    if (!jobId || !job) return
    if (job.status === 'COMPLETED') {
      const label = t(`features.reports.type.${job.reportType}`)
      const name =
        job.fileName ?? `grottoworks-${job.reportType.toLowerCase()}.${job.format.toLowerCase()}`
      downloadReportExport(job.id, name)
        .then(() => toast(t('features.reports.exportedFile', { label })))
        .catch(() => toast(t('common.error'), 'alert'))
        .finally(() => setJobId(undefined))
    } else if (job.status === 'FAILED') {
      setJobError(job.errorMessage ?? t('common.error'))
      setJobId(undefined)
    }
  }, [job, jobId, t, toast])

  const onServerExport = async () => {
    if (!selectedSeason) return
    setJobError(null)
    try {
      const created = await createExport.mutateAsync({
        reportType: type,
        format: 'XLSX',
        seasonId: selectedSeason,
        workAreaId: areaId || undefined,
      })
      setJobId(created.id)
    } catch (error) {
      toast(error instanceof ApiError ? error.message : t('common.error'), 'alert')
    }
  }

  return (
    <div className="w-full min-w-0">
      <PageHeader
        title={t('features.reports.title')}
        sub={`${t('features.reports.sub')}.`}
        actions={
          <>
            <button
              type="button"
              onClick={onExport}
              disabled={!rows.length}
              className="flex h-[38px] items-center gap-[7px] rounded-[11px] border border-[#DBE5D6] bg-white px-3 transition-colors hover:bg-[#F4F8F1] disabled:opacity-55"
            >
              <Download className="size-[13px] text-[#3F7F5B]" aria-hidden />
              <span className="text-[12px] font-semibold text-[#2C463A]">{t('features.reports.export')}</span>
            </button>
            <button
              type="button"
              onClick={() => void onServerExport()}
              disabled={!selectedSeason || !!jobId}
              className="flex h-[38px] items-center gap-[7px] rounded-[11px] bg-[#0A5C36] px-3 text-[12px] font-bold text-white transition-colors hover:bg-[#0D7344] disabled:opacity-55"
            >
              <FileSpreadsheet className="size-[13px] text-[#F2D07A]" aria-hidden />
              {jobId ? t('features.reports.exportRunning') : t('features.reports.exportServer')}
            </button>
            {jobId && (
              <button
                type="button"
                onClick={() => void refetchJob()}
                className="flex h-[38px] items-center rounded-[11px] border border-[#DBE5D6] bg-white px-3 text-[12px] font-semibold text-[#2C463A] transition-colors hover:bg-[#F4F8F1]"
              >
                {t('features.parish.jobRefresh')}
              </button>
            )}
          </>
        }
      />

      {jobId ? (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[#C9DCC9] bg-[#F1F6EE] p-4">
          <div className="min-w-0">
            <p className="text-[11.5px] font-bold text-[#0B2E1F]">
              {job?.status === 'RUNNING'
                ? t('features.reports.jobRunning')
                : t('features.reports.jobQueued')}
            </p>
            <p className="text-[10.5px] text-[#7C9287]">{t('features.reports.jobCanLeave')}</p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => void refetchJob()}>
              {t('features.parish.jobRefresh')}
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setJobId(undefined)}>
              {t('common.close')}
            </Button>
          </div>
        </div>
      ) : null}

      {jobError ? (
        <InlineAlert tone="alert" title={t('features.reports.jobFailedTitle')} className="mb-4">
          <p>{jobError}</p>
        </InlineAlert>
      ) : null}

      <div className="mb-[16px] flex w-full flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex max-w-full flex-wrap items-center gap-1 rounded-[12px] bg-[#EAF0E6] p-1">
            {TYPES.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setType(item)}
                aria-pressed={item === type}
                className={cn(
                  'flex h-[30px] items-center rounded-[9px] px-[11px] text-[11px] transition-colors',
                  item === type
                    ? 'bg-white font-bold text-[#0A5C36] shadow-[0px_1px_3px_#06281B1A]'
                    : 'font-medium text-[#7C9287] hover:text-[#0B2E1F]',
                )}
              >
                {t(`features.reports.type.${item}`)}
              </button>
            ))}
          </div>
          <select
            aria-label={t('features.donations.season')}
            className="h-8 rounded-[9px] border border-[#DBE5D6] bg-[#F7F9F5] px-2.5 text-[10.5px] text-[#2C463A]"
            value={selectedSeason}
            onChange={(e) => setSeasonId(e.target.value)}
          >
            {seasons.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <select
            aria-label={t('features.allocations.area')}
            className="h-8 rounded-[9px] border border-[#DBE5D6] bg-[#F7F9F5] px-2.5 text-[10.5px] text-[#2C463A]"
            value={areaId}
            onChange={(e) => setAreaId(e.target.value)}
          >
            <option value="">{t('features.reports.allAreas')}</option>
            {areas.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </div>
        {data && (
          <span className="font-mono text-[9px] text-[#96AAA0]">
            {t('features.reports.scope')}: {data.scope} · {t('features.reports.generatedAt')}: {viDateTime(data.generatedAt)}
          </span>
        )}
      </div>

      {isPending ? (
        <p className="py-10 text-center font-mono text-xs text-[#8AA298]">{t('common.loading')}</p>
      ) : isError ? (
        <ErrorState message={t('features.reports.error')} onRetry={() => void refetch()} />
      ) : !data ? (
        <EmptyState text={t('features.reports.empty')} hint={t('features.reports.emptyHint')} />
      ) : (
        <>
          {chartConfig && (
            <div
              id={chartConfig.sectionId}
              className="mb-[16px] flex w-full flex-col items-start gap-[14px] xl:flex-row"
            >
              <div className="flex w-full min-w-0 flex-1 flex-col gap-[14px]">
                <div id={chartConfig.kpiId} className="w-full min-w-0">
                  <KpiStrip columns={chartConfig.kpiColumns} items={chartConfig.kpis} />
                </div>

                {chartConfig.mainCard && (
                  <ChartCard
                    id={chartConfig.mainCard.id}
                    title={chartConfig.mainCard.title}
                    sub={chartConfig.mainCard.sub}
                    legend={chartConfig.mainCard.legend}
                  >
                    <BarRows
                      rows={chartConfig.mainCard.rows}
                      max={chartConfig.mainCard.max}
                      trackWidth={440}
                      trackHeight={18}
                      radius={5}
                      labelWidth={170}
                      valueWidth={68}
                      valueClass="text-[11px]"
                      emptyLabel={t('features.reports.noRows')}
                      ariaLabel={chartConfig.mainCard.ariaLabel}
                    />
                  </ChartCard>
                )}
              </div>

              {chartConfig.sideCard && (
                <aside className="flex w-full shrink-0 flex-col gap-[14px] xl:w-[320px]">
                  <ChartCard
                    id={chartConfig.sideCard.id}
                    title={chartConfig.sideCard.title}
                    sub={chartConfig.sideCard.sub}
                  >
                    <PercentRing
                      percent={chartConfig.sideCard.percent}
                      label={chartConfig.sideCard.ringLabel}
                      size={104}
                      legendLayout={chartConfig.sideCard.legendLayout}
                      ariaLabel={chartConfig.sideCard.ariaLabel}
                      legend={chartConfig.sideCard.legend}
                    />
                  </ChartCard>
                </aside>
              )}
            </div>
          )}

          {data.notes.length > 0 && (
            <ul className="mb-3 flex w-full flex-col gap-1 rounded-[12px] border border-[#E9EFE6] bg-[#F7F9F5] p-[9px_12px]">
              {data.notes.map((note, index) => (
                <li key={index} className="text-[10px] leading-[15px] text-[#7C9287]">
                  {note}
                </li>
              ))}
            </ul>
          )}

          <div className="w-full min-w-0 overflow-hidden rounded-[16px] border border-[#E3EAE0] bg-white shadow-[0px_1px_2px_#06281B0A]">
            <div className="flex w-full items-center justify-between gap-3 px-4 py-[13px]">
              <span className="text-[9.5px] font-semibold uppercase tracking-[1.1px] text-[#8C9F94]">
                {t(`features.reports.type.${type}`)}
              </span>
              <span className="flex w-fit items-center rounded-full bg-[#F1F6EE] px-[9px] py-1 text-[10px] font-bold text-[#4F7A61]">
                {t('features.reports.rowCount', { defaultValue: '{{count}} dòng', count: rows.length })}
              </span>
            </div>
            <div className="h-px w-full bg-[#ECF1E9]" />
            <div className="w-full overflow-x-auto">
              <table className="w-full">
                <thead className="bg-[#F7F9F5]">
                  <tr>
                    {data.columns.map((column) => (
                      <th
                        key={column.key}
                        className="whitespace-nowrap px-4 py-[10px] text-left font-mono text-[9px] font-semibold uppercase tracking-[0.9px] text-[#8C9F94]"
                      >
                        {column.label}
                        {column.unit ? ` (${column.unit})` : ''}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.length === 0 ? (
                    <tr>
                      <td colSpan={data.columns.length} className="px-4 py-8 text-center text-[11px] text-[#A3B4A9]">
                        {t('features.reports.noRows')}
                      </td>
                    </tr>
                  ) : (
                    rows.map((row, index) => (
                      <tr
                        key={index}
                        {...rowActivation(row, setDetailRow)}
                        className={`border-t border-[#F0F4EC] ${CLICKABLE_ROW}`}
                      >
                        {data.columns.map((column) => (
                          <td
                            key={column.key}
                            className={cn(
                              'whitespace-nowrap px-4 py-[10px] text-[10.5px] text-[#233A2E]',
                              typeof row[column.key] === 'number' && 'tabular',
                            )}
                          >
                            {formatValue(row[column.key], column.key)}
                          </td>
                        ))}
                      </tr>
                    ))
                  )}
                </tbody>
                {data.columns.some((column) => column.key in (data.totals ?? {})) && (
                  <tfoot className="border-t border-[#ECF1E9] bg-[#FBFAF6]">
                    <tr>
                      {data.columns.map((column, index) => (
                        <td
                          key={column.key}
                          className={cn(
                            'whitespace-nowrap px-4 py-[10px] font-mono text-[10.5px] font-bold text-[#0B2E1F]',
                            index > 0 && 'tabular',
                          )}
                        >
                          {index === 0
                            ? t('features.reports.totals')
                            : formatValue((data.totals as Record<string, unknown>)[column.key], column.key)}
                        </td>
                      ))}
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>
        </>
      )}

      {recognition && (recognition.ranking?.length ?? 0) > 0 && (
        <div className="mt-4 w-full overflow-hidden rounded-[16px] border border-[#E3EAE0] bg-white shadow-[0px_1px_2px_#06281B0A]">
          <div className="flex w-full items-center justify-between gap-3 px-4 py-[13px]">
            <span className="text-[9.5px] font-semibold uppercase tracking-[1.1px] text-[#8C9F94]">
              {t('features.reports.recognitionRanking')}
            </span>
            <span className="tabular font-mono text-[9.5px] text-[#96AAA0]">
              {t('features.reports.recognitionTotals', {
                points: recognition.totalPoints,
                contributors: recognition.contributors,
              })}
            </span>
          </div>
          <ol className="flex w-full flex-col">
            {recognition.ranking.slice(0, 10).map((row) => (
              <li
                key={row.userId}
                className="flex w-full items-center justify-between gap-3 border-t border-[#F0F4EC] px-4 py-[10px]"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <span className="tabular w-6 shrink-0 font-mono text-[10px] font-bold text-[#C98A12]">#{row.rank}</span>
                  <span className="truncate text-[11px] font-semibold text-[#0B2E1F]">
                    {row.displayName ?? row.userId.slice(0, 8)}
                  </span>
                </span>
                <span className="tabular shrink-0 font-mono text-[9.5px] text-[#8AA298]">
                  {t('features.reports.recognitionRow', {
                    points: row.totalPoints,
                    contributions: row.contributions,
                  })}
                </span>
              </li>
            ))}
          </ol>
        </div>
      )}

      <DetailDialog
        open={detailRow !== null}
        onClose={() => setDetailRow(null)}
        title={t('features.reports.rowDetailTitle')}
        subtitle={t(`features.reports.type.${type}`)}
        fields={
          detailRow && data
            ? data.columns.map((column) => ({
                label: column.unit ? `${column.label} (${column.unit})` : column.label,
                value: formatValue(detailRow[column.key], column.key),
              }))
            : []
        }
      />
    </div>
  )
}
