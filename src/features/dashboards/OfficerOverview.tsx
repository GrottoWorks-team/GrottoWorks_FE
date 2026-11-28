// Tổng quan trưởng nhóm vật tư (route /material-officer, index route).
// Dữ liệu THẬT: khu vực mình phụ trách vật tư trong mùa đang chọn + độ phủ
// leader/hạn; số liệu vật tư/mua sắm/quyên góp lấy từ
// GET /api/v1/dashboards/materials (Reporting, scope = khu mình phụ trách).
// Bố cục/màu/cỡ chữ theo bản thiết kế Pen "Vật tư — Dashboard Vật Tư".
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { AlertTriangle, ArrowUpRight, Boxes, ClipboardList, MapPin } from 'lucide-react'
import { PageHeader } from '@/components/shared/PageHeader'
import { EmptyState } from '@/components/shared/EmptyState'
import { ErrorState } from '@/components/shared/ErrorState'
import { formatQuantity } from '@/lib/format'
import { cn } from '@/lib/utils'
import { useDashboardData, useMaterialDashboard, type MaterialLineDto } from './api'

const CARD =
  'w-full overflow-hidden rounded-[16px] border border-[#E3EAE0] bg-white shadow-[0px_1px_2px_#06281B0A]'
const RULE = 'h-px w-full bg-[#ECF1E9]'
const TH = 'font-mono text-[9px] font-semibold uppercase tracking-[1px] text-[#8C9F94]'
const SELECT_CLS =
  'h-[38px] max-w-56 rounded-[11px] border border-[#DBE5D6] bg-white px-3 text-[12px] font-semibold text-[#2C463A] focus-visible:outline-none focus-visible:border-[#0A5C36]'

export default function OfficerOverview() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const { areas, coverage, isPending } = useDashboardData()

  const requestedAreaId = searchParams.get('area')
  const area = areas.find((a) => a.id === requestedAreaId) ?? areas[0] ?? null
  const {
    data: materialDashboard,
    isPending: materialPending,
    isError: materialError,
    refetch: refetchMaterials,
  } = useMaterialDashboard({ workAreaId: area?.id })

  // "Vật tư nào sắp thiếu": chỉ dòng còn thiếu, thiếu nhiều lên trước.
  const shortageLines = useMemo(
    () =>
      (materialDashboard?.lines ?? []).filter((line) => line.shortage > 0).sort((a, b) => b.shortage - a.shortage),
    [materialDashboard],
  )
  const allLines = materialDashboard?.lines ?? []
  const enoughLines = allLines.length - shortageLines.length
  const pendingPurchases = materialDashboard?.purchases.pendingApproval ?? 0
  const upcomingDonations = materialDashboard?.donations.openPledges ?? 0

  const selectArea = (areaId: string) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        if (areaId) next.set('area', areaId)
        else next.delete('area')
        return next
      },
      { replace: true },
    )
  }

  const stats = [
    {
      key: 'areas',
      icon: MapPin,
      warn: false,
      label: t('features.dashboards.officerAreas', { defaultValue: 'Khu vực phụ trách' }),
      value: String(coverage.total),
      hint: area?.name ?? t('features.dashboards.officerTitleNoArea'),
    },
    {
      key: 'shortage',
      icon: AlertTriangle,
      warn: shortageLines.length > 0,
      label: t('features.dashboards.shortageMaterials'),
      value: String(shortageLines.length),
      hint: shortageLines.length
        ? shortageLines
            .slice(0, 3)
            .map((line) => line.materialName ?? line.materialCode ?? '—')
            .join(' · ')
        : t('features.dashboards.noShortage', { defaultValue: 'Không còn mặt hàng nào thiếu' }),
    },
    {
      key: 'pending',
      icon: ClipboardList,
      warn: pendingPurchases > 0,
      label: t('features.dashboards.pendingPurchases'),
      value: String(pendingPurchases),
      hint: t('features.dashboards.pendingApprovalHint', { defaultValue: 'Đang chờ ban phụ trách duyệt' }),
    },
  ]

  const summary = [
    {
      key: 'lines',
      label: t('features.dashboards.summaryLines', { defaultValue: 'Mặt hàng trong khu' }),
      value: allLines.length,
      tone: 'text-[#0B2E1F]',
    },
    {
      key: 'enough',
      label: t('features.dashboards.summaryEnough', { defaultValue: 'Đủ vật tư' }),
      value: enoughLines,
      tone: 'text-[#1B6B45]',
    },
    {
      key: 'shortage',
      label: t('features.dashboards.summaryShortage', { defaultValue: 'Thiếu hụt' }),
      value: shortageLines.length,
      tone: 'text-[#A33F37]',
    },
    {
      key: 'pending',
      label: t('features.dashboards.pendingPurchases'),
      value: pendingPurchases,
      tone: 'text-[#9A6A0C]',
    },
    {
      key: 'pledges',
      label: t('features.dashboards.openPledges'),
      value: upcomingDonations,
      tone: 'text-[#0B2E1F]',
    },
  ]

  return (
    <div>
      <PageHeader
        title={
          area
            ? area.name.startsWith(t('features.areas.namePrefix'))
              ? area.name
              : t('features.dashboards.officerTitle', { name: area.name })
            : t('features.dashboards.officerTitleNoArea')
        }
        sub={
          areas.length > 1
            ? t('features.dashboards.officerSubMulti', { count: areas.length })
            : t('features.dashboards.officerSub')
        }
        actions={
          area && (
            <>
              {areas.length > 1 && (
                <select
                  aria-label={t('features.tasks.area')}
                  value={area.id}
                  onChange={(e) => selectArea(e.target.value)}
                  className={SELECT_CLS}
                >
                  {areas.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              )}
              <button
                type="button"
                onClick={() => navigate('/material-officer/materials')}
                className="flex h-[38px] items-center gap-[7px] rounded-[11px] border border-[#DBE5D6] bg-white px-3 text-[12px] font-semibold text-[#2C463A] transition-colors hover:bg-[#F4F8F1]"
              >
                {t('features.dashboards.viewMaterials')}
                <ArrowUpRight className="size-[13px] text-[#3F7F5B]" aria-hidden />
              </button>
            </>
          )
        }
      />

      {isPending ? (
        <p className="py-10 text-center font-mono text-xs text-[#8AA298]">{t('common.loading')}</p>
      ) : !area ? (
        <div className={CARD}>
          <EmptyState text={t('features.materials.noArea')} />
        </div>
      ) : (
        <div className="flex w-full flex-col gap-[16px]">
          <div className="grid w-full gap-[14px] sm:grid-cols-3">
            {stats.map(({ key, icon: Icon, label, value, hint, warn }) => (
              <section
                key={key}
                className="flex w-full flex-col gap-[9px] rounded-[16px] border border-[#E3EAE0] bg-white p-[15px] shadow-[0px_1px_2px_#06281B0A]"
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span
                    className={cn(
                      'grid size-[26px] shrink-0 place-items-center rounded-[8px]',
                      warn ? 'bg-[#F7F4E7]' : 'bg-[#EDF4EA]',
                    )}
                  >
                    <Icon className={cn('size-[13px]', warn ? 'text-[#A8830F]' : 'text-[#3F7F5B]')} aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1 text-right font-mono text-[8.5px] font-semibold uppercase leading-[13px] tracking-[1px] text-[#97AB9E]">
                    {label}
                  </span>
                </div>
                <span className="font-mono text-[28px] font-extrabold leading-none tracking-[-1px] text-[#0B2E1F]">
                  {value}
                </span>
                <span className="w-full truncate text-[10.5px] leading-[15px] text-[#8AA298]">{hint}</span>
              </section>
            ))}
          </div>

          <div className="flex w-full flex-col items-start gap-[16px] xl:flex-row">
            <section id="mo-overview-shortage" className={cn(CARD, 'min-w-0 flex-1')}>
              <div className="flex w-full items-center justify-between gap-3 px-4 py-[14px]">
                <span className="text-[9.5px] font-semibold uppercase tracking-[1.1px] text-[#8C9F94]">
                  {t('features.dashboards.shortageTableTitle')}
                </span>
                <span
                  className={cn(
                    'flex w-fit items-center rounded-full px-[9px] py-1 text-[10px] font-bold',
                    shortageLines.length ? 'bg-[#FBEDEA] text-[#A33F37]' : 'bg-[#F1F6EE] text-[#4F7A61]',
                  )}
                >
                  {t('features.dashboards.shortageChip', {
                    defaultValue: '{{count}} mặt hàng thiếu',
                    count: shortageLines.length,
                  })}
                </span>
              </div>
              <div className={RULE} />
              <div className="flex w-full items-center gap-3 bg-[#F7F9F5] px-4 py-[10px]">
                <span className={cn(TH, 'min-w-0 flex-1')}>{t('features.materials.name')}</span>
                <span className={cn(TH, 'w-[90px] shrink-0 text-right')}>{t('features.dashboards.colRequired', { defaultValue: 'Yêu cầu' })}</span>
                <span className={cn(TH, 'w-[90px] shrink-0 text-right')}>{t('features.dashboards.colAvailable', { defaultValue: 'Sẵn có' })}</span>
                <span className={cn(TH, 'w-[130px] shrink-0')}>{t('features.dashboards.colShortage', { defaultValue: 'Thiếu' })}</span>
              </div>

              {materialError ? (
                <ErrorState compact onRetry={() => void refetchMaterials()} />
              ) : materialPending ? (
                <p className="py-10 text-center font-mono text-xs text-[#8AA298]">{t('common.loading')}</p>
              ) : allLines.length === 0 ? (
                <div className="flex flex-col items-center gap-[9px] px-4 py-10 text-center">
                  <Boxes className="size-6 text-[#C2D0C4]" aria-hidden />
                  <span className="text-[12px] font-semibold text-[#7C9287]">{t('features.dashboards.noShortage')}</span>
                  <span className="w-[340px] max-w-full text-[10px] leading-[15px] text-[#A3B4A9]">
                    {t('features.dashboards.noShortageHint')}
                  </span>
                </div>
              ) : (
                <ul className="flex w-full flex-col">
                  {allLines.map((line: MaterialLineDto) => {
                    const short = line.shortage > 0
                    return (
                      <li
                        key={`${line.workAreaId}-${line.materialId}`}
                        className="flex w-full items-center gap-3 border-b border-[#F0F4EC] px-4 py-[10px] last:border-0"
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-[10px]">
                          <span className="w-fit shrink-0 rounded-[6px] bg-[#F3F6F1] px-[6px] py-[3px] font-mono text-[8.5px] font-bold tracking-[0.5px] text-[#52705F]">
                            {line.materialCode ?? '—'}
                          </span>
                          <div className="flex min-w-0 flex-col">
                            <span className="truncate text-[11.5px] font-bold text-[#0B2E1F]">
                              {line.materialName ?? line.materialCode ?? '—'}
                            </span>
                            <span className="truncate font-mono text-[8.5px] text-[#A3B4A9]">{line.unit ?? '—'}</span>
                          </div>
                        </div>
                        <span className="w-[90px] shrink-0 text-right font-mono text-[11px] text-[#233A2E]">
                          {formatQuantity(line.required, undefined)}
                        </span>
                        <span className="w-[90px] shrink-0 text-right font-mono text-[11px] text-[#233A2E]">
                          {formatQuantity(line.confirmedAvailable, undefined)}
                        </span>
                        <span className="w-[130px] shrink-0">
                          <span
                            className={cn(
                              'inline-flex items-center rounded-full border px-2 py-[3px] text-[9.5px] font-semibold',
                              short
                                ? 'border-[#EFCFC7] bg-[#FBEDEA] text-[#A33F37]'
                                : 'border-[#CBE3D2] bg-[#E9F4EC] text-[#1B6B45]',
                            )}
                          >
                            {short
                              ? t('features.dashboards.shortageOf', {
                                  defaultValue: 'Thiếu {{quantity}} {{unit}}',
                                  quantity: formatQuantity(line.shortage, undefined),
                                  unit: line.unit ?? '',
                                })
                              : t('features.dashboards.enoughStock', { defaultValue: 'Đủ vật tư' })}
                          </span>
                        </span>
                      </li>
                    )
                  })}
                </ul>
              )}

              <div className="flex w-full items-center justify-between border-t border-[#ECF1E9] px-4 py-[11px]">
                <span className="text-[10.5px] text-[#96AAA0]">
                  {t('features.dashboards.linesFoot', {
                    defaultValue: '{{total}} mặt hàng · {{shortage}} thiếu hụt cần bổ sung',
                    total: allLines.length,
                    shortage: shortageLines.length,
                  })}
                </span>
              </div>
            </section>

            <div className="flex w-full shrink-0 flex-col gap-[16px] xl:w-[300px]">
              <section className={CARD}>
                <div className="px-4 py-[14px]">
                  <span className="font-mono text-[9px] font-semibold uppercase tracking-[1.1px] text-[#8C9F94]">
                    {t('features.dashboards.materialsSummary')}
                  </span>
                </div>
                <div className={RULE} />
                <div className="flex w-full flex-col px-4 pb-3 pt-[6px]">
                  {summary.map((row) => (
                    <div
                      key={row.key}
                      className="flex w-full items-center justify-between gap-2 border-b border-[#F0F4EC] py-[9px] last:border-0"
                    >
                      <span className="text-[10.5px] text-[#6B8175]">{row.label}</span>
                      <span className={cn('font-mono text-[10.5px] font-bold', row.tone)}>{row.value}</span>
                    </div>
                  ))}
                </div>
              </section>

              <section className="relative flex w-full flex-col gap-[8px] overflow-hidden rounded-[14px] bg-[#0A5C36] p-[13px_14px]">
                <div className="absolute left-[180px] top-[-80px] size-[200px] rounded-full bg-[#E9B9492E] blur-[25px]" />
                <span className="relative z-[1] w-fit font-mono text-[8.5px] font-bold tracking-[1.1px] text-[#F2D07A]">
                  {t('features.dashboards.suggestHead', { defaultValue: 'Gợi ý xử lý' })}
                </span>
                <p className="relative z-[2] w-full text-[11px] leading-[18px] text-[#CFE0D4]">
                  {shortageLines.length
                    ? t('features.dashboards.suggestBody', {
                        defaultValue: 'Vật tư đang thiếu trong khu — tạo yêu cầu cung cấp bổ sung để ban phụ trách cấp từ kho tổng.',
                      })
                    : t('features.dashboards.suggestEnough', {
                        defaultValue: 'Khu đã đủ vật tư cho kế hoạch hiện tại. Tiếp tục theo dõi khi có việc mới.',
                      })}
                </p>
                <button
                  type="button"
                  onClick={() => navigate('/material-officer/purchases')}
                  className="relative z-[2] flex h-[30px] w-fit items-center gap-[6px] rounded-[8px] bg-[#12805A] px-3 text-[10.5px] font-bold text-white transition-colors hover:bg-[#0D7344]"
                >
                  <ClipboardList className="size-[11px]" aria-hidden />
                  {t('features.dashboards.createRequest', { defaultValue: 'Tạo yêu cầu bổ sung' })}
                </button>
              </section>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
