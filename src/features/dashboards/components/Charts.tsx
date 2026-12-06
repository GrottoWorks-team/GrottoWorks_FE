// Bộ chart dùng chung cho 6 màn dashboard/báo cáo.
// Số đo lấy ĐÚNG theo node trong KHOA.pen (đọc bằng Pen MCP + export HTML):
//   KPI Strip: 6 thẻ, gap 12, pad [12,14], nhãn mono 7.5px, số 21px, phụ 8.5px
//   Nhãn mục: pad [8,2,0,2], mono 9.5px bold #0B6B44, ghi chú phải 9.5px
//   Thẻ chart: head pad [13,15], mono 9px + phụ 9.5px/13px, rule #ECF1E9
//   Thanh ngang: track 210 / 170 / 150 / 440, cao 13 / 14 / 18, bo 4 / 5
//   Vòng: 104 / 110 / 112 / 116, số 18–19px extrabold, nhãn 8px
//   Cột: plot 142 / 150 / 158, cột 36 / 46, cashflow trục Y 30×196, lưới 46px
// Không thêm thư viện. Mọi chart nhận số liệu đã tính từ component cha —
// ở đây không gọi API, không tự bịa số.
import type { ReactNode } from 'react'

export const CHART_GREEN = '#4F7A61'
export const CHART_MID = '#1B6B45'
export const CHART_DARK = '#0A5C36'
export const CHART_GOLD = '#E9B949'
export const CHART_RED = '#A33F37'
const BAR_EMPTY = '#E7EEE2'
const TRACK_BG = '#F1F5EE'

/**
 * Trần trục Y "đẹp" cho chart cột: bội số của 1/2/2,5/5 × 10^k, chia hết cho `ticks`.
 * Dùng khi số liệu thật lớn hơn trần cố định (04/12/2026: trang Tài chính mùa có 80 triệu
 * nhưng trục để 8 triệu ⇒ cột cao gấp 10 lần khung, tràn lên che cả tiêu đề thẻ).
 */
export function niceAxisMax(value: number, ticks = 4): number {
  if (!Number.isFinite(value) || value <= 0) return 1
  const rough = value / ticks
  const magnitude = Math.pow(10, Math.floor(Math.log10(rough)))
  const normalized = rough / magnitude
  const step = (normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 2.5 ? 2.5 : normalized <= 5 ? 5 : 10) * magnitude
  return step * ticks
}

export interface ColumnDatum {
  label: string
  value: number
  tone?: 'base' | 'accent' | 'gold'
  display?: string
}

const columnFill = (datum: ColumnDatum) =>
  datum.value <= 0
    ? BAR_EMPTY
    : datum.tone === 'gold'
      ? CHART_GOLD
      : datum.tone === 'accent'
        ? CHART_DARK
        : CHART_GREEN

/** Nhãn mục giữa các hàng chart, đúng kiểu Pen ("TÌNH TRẠNG VẬT TƯ" + ghi chú phải). */
export function SectionLabel({ children, note }: { children: ReactNode; note?: string }) {
  return (
    <div className="flex w-full items-center justify-between gap-3 px-[2px] pb-0 pt-[8px]">
      <span className="font-mono text-[9.5px] font-bold uppercase leading-none tracking-[1.6px] text-[#0B6B44]">
        {children}
      </span>
      {note && <span className="truncate text-[9.5px] leading-none text-[#A3B4A9]">{note}</span>}
    </div>
  )
}

export interface KpiDatum {
  label: string
  value: string
  hint?: string
  tone?: 'ok' | 'warn' | 'danger'
  /** Icon Lucide 11px — đúng bố cục Pen (nhãn mono bên trái, icon bên phải). */
  icon?: ReactNode
}

/** Dải KPI của Pen: nhãn mono 7.5px, số 21px, phụ 8.5px, bo 13. Mặc định 6 thẻ. */
const KPI_COLS: Record<number, string> = {
  2: 'grid-cols-1 sm:grid-cols-2',
  3: 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-3',
  4: 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-4',
  5: 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-5',
  6: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6',
}

export function KpiStrip({ items, columns = 6 }: { items: KpiDatum[]; columns?: number }) {
  return (
    <div className={'grid w-full gap-[12px] ' + (KPI_COLS[columns] ?? KPI_COLS[6])}>
      {items.map((item, index) => (
        <section
          key={`${item.label}-${index}`}
          className="flex min-w-0 flex-col gap-[6px] rounded-[13px] border border-[#E3EAE0] bg-white px-[14px] py-[12px]"
        >
          <div className="flex w-full items-center justify-between gap-[6px]">
            <span
              className="min-w-0 flex-1 truncate font-mono text-[7.5px] font-semibold uppercase leading-[11px] tracking-[0.8px] text-[#97AB9E]"
              title={item.label}
            >
              {item.label}
            </span>
            {item.icon ? (
              <span
                className={
                  '[&>svg]:size-[11px] ' +
                  (item.tone === 'warn' || item.tone === 'danger' ? 'text-[#A33F37]' : 'text-[#0A5C36]')
                }
                aria-hidden
              >
                {item.icon}
              </span>
            ) : null}
          </div>
          <span
            className={
              'tabular truncate font-mono text-[21px] font-extrabold leading-[21px] tracking-[-0.7px] ' +
              (item.tone === 'warn' || item.tone === 'danger' ? 'text-[#A33F37]' : 'text-[#0B2E1F]')
            }
            title={item.value}
          >
            {item.value}
          </span>
          {item.hint && (
            <span className="w-full truncate text-[8.5px] leading-[11px] text-[#A3B4A9]" title={item.hint}>
              {item.hint}
            </span>
          )}
        </section>
      ))}
    </div>
  )
}

/** Khung thẻ chart của Pen: đầu thẻ mono + phụ đề + legend, thân chart. */
export function ChartCard({
  id,
  title,
  sub,
  legend,
  children,
  className,
}: {
  id?: string
  title: string
  sub?: string
  legend?: { label: string; color: string }[]
  children: ReactNode
  className?: string
}) {
  return (
    <section
      id={id}
      className={
        'flex w-full min-w-0 flex-col overflow-hidden rounded-[16px] border border-[#E3EAE0] bg-white shadow-[0px_1px_3px_#06281B0A]' +
        (className ? ` ${className}` : '')
      }
    >
      <div className="flex w-full flex-wrap items-center justify-between gap-x-[10px] gap-y-[6px] px-[15px] py-[13px]">
        <div className="flex min-w-0 flex-1 flex-col gap-[2px]">
          <span className="w-full font-mono text-[9px] font-semibold uppercase leading-none tracking-[1.1px] text-[#8C9F94]">
            {title}
          </span>
          {sub && <span className="w-full text-[9.5px] leading-[13px] text-[#A3B4A9]">{sub}</span>}
        </div>
        {legend && legend.length > 0 && (
          <div className="flex shrink-0 flex-wrap items-center justify-end gap-[8px]">
            {legend.map((item, index) => (
              <span key={`${item.label}-${index}`} className="flex items-center gap-[4px]">
                <span
                  className="size-[7px] shrink-0 rounded-[2px]"
                  style={{ backgroundColor: item.color }}
                  aria-hidden
                />
                <span className="whitespace-nowrap text-[8.5px] leading-none text-[#7C9287]">{item.label}</span>
              </span>
            ))}
          </div>
        )}
      </div>
      <div className="h-px w-full bg-[#ECF1E9]" aria-hidden />
      <div className="flex w-full flex-1 flex-col px-[15px] pb-[15px] pt-[14px]">{children}</div>
    </section>
  )
}

/** Thẻ "chưa có API" — giữ đúng bố cục Pen nhưng không vẽ số ước lượng. */
export function NoApiCard({
  id,
  title,
  sub,
  message,
  hint,
}: {
  id?: string
  title: string
  sub?: string
  message: string
  hint?: string
}) {
  return (
    <ChartCard id={id} title={title} sub={sub}>
      <div className="flex w-full flex-1 flex-col items-center justify-center gap-[7px] py-6 text-center">
        <span className="grid size-[30px] place-items-center rounded-[9px] bg-[#F7F4E7]">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden>
            <path
              d="M12 9v4m0 4h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"
              stroke="#A8830F"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
          </svg>
        </span>
        <span className="text-[11px] font-bold text-[#8A6412]">{message}</span>
        {hint && <span className="max-w-[300px] text-[9.5px] leading-[14px] text-[#A3B4A9]">{hint}</span>}
      </div>
    </ChartCard>
  )
}

/** Cột dọc: giá trị trên đầu cột, nhãn mono dưới, đường base + chú thích. */
export function ColumnChart({
  data,
  foot,
  ariaLabel,
  emptyLabel,
  max: maxOverride,
  plotHeight = 142,
  barWidth = 36,
  valueClass = 'text-[8.5px]',
  labelClass = 'text-[9px]',
}: {
  data: ColumnDatum[]
  foot?: string
  ariaLabel: string
  emptyLabel?: string
  max?: number
  plotHeight?: number
  barWidth?: number
  valueClass?: string
  labelClass?: string
}) {
  if (data.length === 0) {
    return <p className="py-6 text-center text-[10.5px] text-[#A3B4A9]">{emptyLabel}</p>
  }
  const max = maxOverride && maxOverride > 0 ? maxOverride : Math.max(1, ...data.map((d) => d.value))
  return (
    <div role="img" aria-label={ariaLabel} className="flex w-full flex-col">
      <div className="flex w-full items-end justify-around gap-[8px]" style={{ height: plotHeight }}>
        {data.map((datum, index) => {
          const height = datum.value <= 0 ? 3 : Math.max(6, Math.round((datum.value / max) * (plotHeight - 30)))
          return (
            <div key={`${datum.label}-${index}`} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-[5px]">
              <span className={'font-mono font-bold leading-none text-[#2C463A] ' + valueClass}>
                {datum.display ?? datum.value}
              </span>
              <span
                className="shrink-0 rounded-[4px]"
                style={{ width: barWidth, height, backgroundColor: columnFill(datum) }}
                aria-hidden
              />
            </div>
          )
        })}
      </div>
      <div className="flex w-full items-start justify-around gap-[8px] pt-[6px]">
        {data.map((datum, index) => (
          <span
            key={`${datum.label}-${index}`}
            className={'min-w-0 flex-1 truncate text-center font-semibold leading-[12px] text-[#7C9287] ' + labelClass}
            title={datum.label}
          >
            {datum.label}
          </span>
        ))}
      </div>
      {foot && <p className="mt-[8px] w-full text-[9.5px] leading-[14px] text-[#B3C4B8]">{foot}</p>}
    </div>
  )
}

/** Cột dọc có trục Y + lưới ngang (bản "Cashflow Chart" của Pen: plot 196, cột 46). */
export function AxisBarChart({
  data,
  axisMax,
  ariaLabel,
  emptyLabel,
  plotHeight = 196,
  barWidth = 46,
  ticks = 4,
}: {
  data: ColumnDatum[]
  axisMax?: number
  ariaLabel: string
  emptyLabel?: string
  plotHeight?: number
  barWidth?: number
  ticks?: number
}) {
  if (data.length === 0) {
    return <p className="py-6 text-center text-[10.5px] text-[#A3B4A9]">{emptyLabel}</p>
  }
  const max = axisMax && axisMax > 0
    ? axisMax
    : niceAxisMax(Math.max(0, ...data.map((datum) => datum.value)), ticks)
  const gridlines = Array.from({ length: ticks + 1 }, (_, i) => i)
  const tickText = (ratio: number) => {
    const value = max * ratio
    return Number.isInteger(value) ? String(value) : value.toFixed(1)
  }
  const slot = 100 / data.length
  return (
    <div role="img" aria-label={ariaLabel} className="flex w-full flex-col">
      <div className="flex w-full items-start gap-[10px]">
        <div
          className="flex shrink-0 flex-col items-end justify-between font-mono text-[8.5px] leading-none text-[#B3C4B8]"
          style={{ width: 30, height: plotHeight }}
        >
          {gridlines
            .slice()
            .reverse()
            .map((i) => (
              <span key={i}>{tickText(i / ticks)}</span>
            ))}
        </div>
        <div className="relative min-w-0 flex-1 overflow-hidden" style={{ height: plotHeight }}>
          {gridlines.map((i) => (
            <div
              key={i}
              className="absolute inset-x-0 h-px"
              style={{
                top: `${(1 - i / ticks) * 100}%`,
                backgroundColor: i === 0 ? '#DDE6D8' : '#EDF2E9',
              }}
              aria-hidden
            />
          ))}
          {data.map((datum, index) => {
            // Chừa 18px cho nhãn số trên đỉnh cột; kẹp ≤ khung để số liệu vượt trần không tràn ra ngoài.
            const height =
              datum.value <= 0
                ? 4
                : Math.min(plotHeight - 18, Math.max(6, Math.round((datum.value / max) * (plotHeight - 18))))
            return (
              <div
                key={`${datum.label}-${index}`}
                className="absolute bottom-0 flex flex-col items-center"
                style={{ left: `${slot * (index + 0.5)}%`, transform: 'translateX(-50%)', width: 155 }}
              >
                <span className="mb-[2px] font-mono text-[9.5px] font-bold leading-none text-[#4F7A61]">
                  {datum.display ?? datum.value}
                </span>
                <span
                  className="rounded-[5px]"
                  style={{ width: barWidth, height, backgroundColor: columnFill(datum) }}
                  aria-hidden
                />
              </div>
            )
          })}
        </div>
      </div>
      <div className="flex w-full items-start gap-[10px] pt-[8px]">
        <div className="shrink-0" style={{ width: 30 }} aria-hidden />
        <div className="relative min-w-0 flex-1">
          {data.map((datum, index) => (
            <span
              key={`${datum.label}-${index}`}
              className="absolute top-0 -translate-x-1/2 truncate text-center text-[9.5px] font-semibold leading-[12px] text-[#7C9287]"
              style={{ left: `${slot * (index + 0.5)}%`, width: 155 }}
              title={datum.label}
            >
              {datum.label}
            </span>
          ))}
          <span className="block h-[12px]" aria-hidden />
        </div>
      </div>
    </div>
  )
}

export interface RowDatum {
  label: string
  value: number
  display?: string
  /** Dòng phụ mono 8px dưới nhãn (Pen: "1 khu · 2 TNV"). */
  sub?: string
  tone?: 'base' | 'accent' | 'gold' | 'muted'
  /** Phần đã đạt (≤ value): phần còn lại vẽ màu vàng — kiểu Pen vẽ "Đủ / Thiếu". */
  filled?: number
}

const rowFill = (datum: RowDatum) => {
  if (datum.tone === 'muted') return '#C9DCC9'
  if (datum.tone === 'gold') return CHART_GOLD
  if (datum.tone === 'accent') return CHART_DARK
  return CHART_MID
}

/** Thanh ngang: nhãn (+ phụ) — track — giá trị (bản "Task Status Chart" / "Nhân sự theo…"). */
export function BarRows({
  rows,
  foot,
  ariaLabel,
  max: maxOverride,
  emptyLabel,
  trackHeight = 13,
  radius = 4,
  labelWidth = 150,
  valueWidth = 56,
  trackWidth,
  gap = 10,
  valueClass = 'text-[9.5px]',
}: {
  rows: RowDatum[]
  foot?: string
  ariaLabel: string
  max?: number
  emptyLabel?: string
  trackHeight?: number
  radius?: number
  labelWidth?: number
  valueWidth?: number
  /** Pen dùng track cố định (150/170/210/440); bỏ trống = giãn hết phần còn lại. */
  trackWidth?: number
  gap?: number
  valueClass?: string
}) {
  if (rows.length === 0) {
    return <p className="py-6 text-center text-[10.5px] text-[#A3B4A9]">{emptyLabel}</p>
  }
  const max = maxOverride && maxOverride > 0 ? maxOverride : Math.max(1, ...rows.map((row) => row.value))
  const pctOf = (value: number) => `${Math.max(0, Math.min(100, (value / max) * 100))}%`
  return (
    <div role="img" aria-label={ariaLabel} className="flex w-full flex-col gap-[10px]">
      {rows.map((row, index) => (
        <div
          key={`${row.label}-${index}`}
          className="grid w-full items-center"
          style={{
            // Ba cột cố định theo số đo Pen: nhãn | thanh | giá trị. Mọi cột đều
            // minmax(0,…) nên thẻ hẹp thì thanh co lại, không thể đẩy nhãn ra
            // ngoài mép phải như flex được (flex không cắt được tổng bề rộng cố định).
            gridTemplateColumns: trackWidth
              ? `minmax(0,${labelWidth}px) minmax(0,${trackWidth}px) minmax(0,${valueWidth}px)`
              : `minmax(0,${labelWidth}px) minmax(0,1fr) minmax(0,${valueWidth}px)`,
            columnGap: gap,
          }}
        >
          <div className="min-w-0">
            <p className="truncate text-[10px] font-semibold leading-[13px] text-[#233A2E]" title={row.label}>
              {row.label}
            </p>
            {row.sub && (
              <p className="truncate font-mono text-[8px] leading-[11px] text-[#A3B4A9]" title={row.sub}>
                {row.sub}
              </p>
            )}
          </div>
          <div
            data-chart-track
            className="relative w-full overflow-hidden"
            style={{ height: trackHeight, borderRadius: radius, backgroundColor: TRACK_BG }}
          >
            {row.filled !== undefined ? (
              <>
                <div
                  data-chart-fill="rest"
                  className="absolute left-0 top-0"
                  style={{
                    height: trackHeight,
                    borderRadius: radius,
                    width: pctOf(row.value),
                    backgroundColor: CHART_GOLD,
                  }}
                  aria-hidden
                />
                <div
                  data-chart-fill="done"
                  className="absolute left-0 top-0"
                  style={{
                    height: trackHeight,
                    borderRadius: radius,
                    width: pctOf(Math.min(row.filled, row.value)),
                    backgroundColor: CHART_MID,
                  }}
                  aria-hidden
                />
              </>
            ) : (
              <div
                data-chart-fill="done"
                className="absolute left-0 top-0"
                style={{
                  height: trackHeight,
                  borderRadius: radius,
                  width: row.value <= 0 ? 0 : pctOf(row.value),
                  backgroundColor: rowFill(row),
                }}
                aria-hidden
              />
            )}
          </div>
          <span
            className={'tabular block truncate text-right font-mono font-bold text-[#0B2E1F] ' + valueClass}
            title={String(row.display ?? row.value)}
          >
            {row.display ?? row.value}
          </span>
        </div>
      ))}
      {foot && <p className="mt-[2px] text-[9.5px] leading-[14px] text-[#B3C4B8]">{foot}</p>}
    </div>
  )
}

/**
 * So sánh "sẵn có / yêu cầu" từng mặt hàng (bản "TỒN KHO SO VỚI YÊU CẦU"):
 * nhãn 110px (+ đơn vị), track 210×13, giá trị và nhãn Thiếu/Đủ 64px.
 */
export function StockBars({
  rows,
  emptyLabel,
  ariaLabel,
  trackHeight = 13,
  enoughLabel,
  shortLabel,
}: {
  rows: { label: string; unit?: string | null; available: number; required: number; note?: string }[]
  emptyLabel?: string
  ariaLabel: string
  trackHeight?: number
  /** Nhãn "đủ" — truyền từ t() vì file này không tự dịch chữ nào. */
  enoughLabel: string
  /** Nhãn "thiếu N" — truyền từ t() để không hard-code tiếng Việt trong TSX. */
  shortLabel: (missing: number) => string
}) {
  if (rows.length === 0) {
    return <p className="py-6 text-center text-[10.5px] text-[#A3B4A9]">{emptyLabel}</p>
  }
  return (
    <div role="img" aria-label={ariaLabel} className="flex w-full flex-col gap-[10px]">
      {rows.map((row, index) => {
        const fillPct = row.required > 0 ? Math.min(100, (row.available / row.required) * 100) : 100
        const enough = row.required <= 0 || row.available >= row.required
        const tone = enough ? '#1B6B45' : CHART_RED
        return (
          <div key={`${row.label}-${index}`} className="flex w-full items-center gap-[10px]">
            {/* Đủ chỗ thì đúng 110px như Pen; thiếu chỗ (hàng 3 cột ở màn hẹp) thì co
                lại, chữ cắt bằng truncate, không đẩy giá trị ra ngoài thẻ. */}
            <div className="flex w-[110px] min-w-[64px] shrink flex-col gap-px">
              <span className="truncate text-[10px] font-semibold leading-[13px] text-[#233A2E]" title={row.label}>
                {row.label}
              </span>
              {row.unit && (
                <span className="truncate font-mono text-[8px] leading-none text-[#A3B4A9]">{row.unit}</span>
              )}
            </div>
            <div
              className="relative min-w-[56px] max-w-[210px] flex-1 overflow-hidden rounded-[4px]"
              style={{ height: trackHeight, backgroundColor: TRACK_BG }}
            >
              <div
                className="absolute left-0 top-0 rounded-[4px]"
                style={{
                  height: trackHeight,
                  width: `${row.required > 0 ? fillPct : 100}%`,
                  backgroundColor: enough ? '#1B6B45' : BAR_EMPTY,
                }}
                aria-hidden
              />
            </div>
            <span
              className="w-[64px] shrink-0 truncate text-right font-mono text-[9px] font-bold"
              style={{ color: tone }}
              title={`${row.available} / ${row.required}`}
            >
              {row.available} / {row.required}
            </span>
            <span className="w-[64px] shrink-0 truncate text-right text-[8.5px] font-semibold" style={{ color: tone }}>
              {row.note ?? (enough ? enoughLabel : shortLabel(Math.max(0, row.required - row.available)))}
            </span>
          </div>
        )
      })}
    </div>
  )
}

export interface StackDatum {
  label: string
  done: number
  open: number
}

/** Cột chồng xong / đang mở (bản "NHIỆM VỤ THEO KHU" của Pen). */
export function StackedColumns({
  data,
  foot,
  ariaLabel,
  emptyLabel,
  plotHeight = 142,
  barWidth = 36,
}: {
  data: StackDatum[]
  foot?: string
  ariaLabel: string
  emptyLabel?: string
  plotHeight?: number
  barWidth?: number
}) {
  if (data.length === 0) {
    return <p className="py-6 text-center text-[10.5px] text-[#A3B4A9]">{emptyLabel}</p>
  }
  const totals = data.map((datum) => datum.done + datum.open)
  const max = Math.max(1, ...totals)
  return (
    <div role="img" aria-label={ariaLabel} className="flex w-full flex-col">
      <div className="flex w-full items-end justify-around gap-[8px]" style={{ height: plotHeight }}>
        {data.map((datum, index) => {
          const total = totals[index]
          const totalHeight = total <= 0 ? 3 : Math.max(6, Math.round((total / max) * (plotHeight - 26)))
          const doneHeight = total <= 0 ? 0 : Math.round((datum.done / total) * totalHeight)
          const openHeight = totalHeight - doneHeight
          return (
            <div key={`${datum.label}-${index}`} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-[5px]">
              <span className="font-mono text-[8.5px] font-bold leading-none text-[#2C463A]">{total}</span>
              <span
                className="flex shrink-0 flex-col overflow-hidden rounded-[4px]"
                style={{ width: barWidth, height: totalHeight }}
              >
                {openHeight > 0 && <span style={{ height: openHeight, backgroundColor: CHART_GOLD }} aria-hidden />}
                {doneHeight > 0 && <span style={{ height: doneHeight, backgroundColor: CHART_MID }} aria-hidden />}
              </span>
            </div>
          )
        })}
      </div>
      <div className="flex w-full items-start justify-around gap-[8px] pt-[6px]">
        {data.map((datum, index) => (
          <span
            key={`${datum.label}-${index}`}
            className="min-w-0 flex-1 truncate text-center text-[9px] font-semibold leading-[12px] text-[#7C9287]"
            title={datum.label}
          >
            {datum.label}
          </span>
        ))}
      </div>
      {foot && <p className="mt-[8px] w-full text-[9.5px] leading-[14px] text-[#B3C4B8]">{foot}</p>}
    </div>
  )
}

/** Vòng tròn %: track xám + cung xanh, số 18px ở giữa, legend dạng dòng. */
export function PercentRing({
  percent,
  label,
  legend,
  ariaLabel,
  size = 110,
  legendLayout = 'rows',
  stacked,
}: {
  percent: number
  label: string
  legend?: { label: string; value: string; tone: 'dark' | 'light' | 'gold' }[]
  ariaLabel: string
  size?: number
  legendLayout?: 'stack' | 'rows'
  /** true = vòng đứng trên legend (Pen "Ngân sách mùa"). */
  stacked?: boolean
}) {
  const safe = Math.max(0, Math.min(100, Math.round(percent)))
  const stroke = Math.round((size / 110) * 9)
  const radius = size / 2 - stroke / 2 - 3
  const center = size / 2
  const circumference = 2 * Math.PI * radius
  const dash = (safe / 100) * circumference
  const swatch = (tone: 'dark' | 'light' | 'gold') =>
    tone === 'dark' ? CHART_MID : tone === 'gold' ? CHART_GOLD : '#C9DCC9'
  const ring = (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="shrink-0" aria-hidden>
      <circle cx={center} cy={center} r={radius} fill="none" stroke="#EDF2E9" strokeWidth={stroke} />
      <circle
        cx={center}
        cy={center}
        r={radius}
        fill="none"
        stroke={CHART_MID}
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeDasharray={`${dash} ${circumference - dash}`}
        transform={`rotate(-90 ${center} ${center})`}
      />
      <text
        x={center}
        y={center + 2}
        textAnchor="middle"
        className="fill-[#0B2E1F] font-mono text-[18px] font-extrabold"
        style={{ letterSpacing: '-0.6px' }}
      >
        {safe}%
      </text>
      <text x={center} y={center + 15} textAnchor="middle" className="fill-[#A3B4A9] text-[8px]">
        {label}
      </text>
    </svg>
  )
  // Truyền từ t() nên không hard-code chữ; chỉ giãn hết bề ngang khi có chú giải
  // hoặc kiểu xếp chồng. Vòng trần nằm trong hàng flex phải là shrink-0, không thì
  // nó chiếm hết chỗ và bóp cột bên cạnh về 0 (nhãn bị cắt cụt).
  const hasLegend = Boolean(legend && legend.length > 0)
  return (
    <div
      role="img"
      aria-label={ariaLabel}
      className={
        stacked
          ? 'flex w-full flex-col gap-[8px]'
          : hasLegend
            ? 'flex w-full items-center gap-[16px]'
            : 'flex w-auto shrink-0 items-center'
      }
    >
      {ring}
      {legend && legend.length > 0 && (
        <div className={'flex min-w-0 flex-1 flex-col ' + (legendLayout === 'stack' ? 'gap-[9px]' : 'gap-[7px]')}>
          {legendLayout === 'stack'
            ? legend.map((item, index) => (
                <div key={`${item.label}-${index}`} className="flex w-full flex-col gap-[3px]">
                  <span className="flex items-center gap-[5px]">
                    <span
                      className="size-[7px] shrink-0 rounded-[2px]"
                      style={{ backgroundColor: swatch(item.tone) }}
                      aria-hidden
                    />
                    <span className="truncate text-[9.5px] text-[#8AA298]">{item.label}</span>
                  </span>
                  <span className="tabular font-mono text-[11px] font-bold text-[#0B2E1F]">{item.value}</span>
                </div>
              ))
            : legend.map((item, index) => (
                <div key={`${item.label}-${index}`} className="flex w-full items-center justify-between gap-2">
                  <span className="flex min-w-0 items-center gap-[5px]">
                    <span
                      className="size-[7px] shrink-0 rounded-[2px]"
                      style={{ backgroundColor: swatch(item.tone) }}
                      aria-hidden
                    />
                    <span className="truncate text-[9.5px] text-[#8AA298]">{item.label}</span>
                  </span>
                  <span className="tabular shrink-0 font-mono text-[9.5px] font-bold text-[#0B2E1F]">{item.value}</span>
                </div>
              ))}
        </div>
      )}
    </div>
  )
}

export interface MiniRow {
  title: string
  sub?: string
  dot: string
}

/** Danh sách ngắn có chấm màu (Pen "HÀNG QUYÊN GÓP SẮP VỀ" / "VIỆC CẦN LÀM"). */
export function MiniList({
  rows,
  emptyLabel,
  ariaLabel,
  maxHeight,
}: {
  rows: MiniRow[]
  emptyLabel?: string
  ariaLabel: string
  maxHeight?: number
}) {
  if (rows.length === 0) {
    return <p className="py-6 text-center text-[10.5px] text-[#A3B4A9]">{emptyLabel}</p>
  }
  return (
    <ul
      role="list"
      aria-label={ariaLabel}
      className="flex w-full flex-col gap-[4px] px-[15px] pb-[14px] pt-[8px]"
      style={maxHeight ? { maxHeight, overflowY: 'auto' } : undefined}
    >
      {rows.map((row, index) => (
        <li
          key={`${row.title}-${index}`}
          className="flex w-full items-center justify-between gap-[10px] border-b border-[#F0F4EC] py-[9px] last:border-0"
        >
          <div className="flex min-w-0 flex-1 flex-col gap-px">
            <span className="truncate text-[10px] font-semibold leading-none text-[#233A2E]" title={row.title}>
              {row.title}
            </span>
            {row.sub && (
              <span className="truncate font-mono text-[8.5px] leading-none text-[#A3B4A9]" title={row.sub}>
                {row.sub}
              </span>
            )}
          </div>
          <span className="size-[6px] shrink-0 rounded-full" style={{ backgroundColor: row.dot }} aria-hidden />
        </li>
      ))}
    </ul>
  )
}
