// 05/12/2026: hiển thị tiền cho "giống tiền" — nhóm nghìn + ₫ + màu theo dấu.
// `Money` dùng cho chỗ chỉ đọc; `MoneyInput` dùng cho ô nhập tiền (giữ chuỗi số thô,
// hiển thị nhóm nghìn khi gõ, hậu tố ₫).
import { useId } from 'react'
import { formatVnd } from '@/lib/format'
import { cn } from '@/lib/utils'

const GROUP = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 })

function groupDigits(raw: string): string {
  const digits = raw.replace(/[^\d]/g, '')
  if (!digits) return ''
  return GROUP.format(Number(digits))
}

export function Money({
  value,
  className,
  tone = 'default',
}: {
  value: number | null | undefined
  className?: string
  tone?: 'default' | 'in' | 'out' | 'net'
}) {
  const negative = typeof value === 'number' && value < 0
  const color =
    negative || tone === 'out'
      ? 'text-destructive'
      : tone === 'in'
        ? 'text-emerald-600'
        : 'text-foreground'
  return (
    <span className={cn('tabular-nums font-semibold', color, className)}>{formatVnd(value)}</span>
  )
}

export function MoneyInput({
  id,
  value,
  onChange,
  ariaLabel,
  disabled,
  className,
  placeholder = '0',
  showFormatted = false,
}: {
  id?: string
  /** Chuỗi số thô (chỉ chữ số). */
  value: string
  onChange: (raw: string) => void
  ariaLabel?: string
  disabled?: boolean
  className?: string
  placeholder?: string
  /** Hiện thêm một dòng nhỏ bên dưới: số tiền đã nhập (vd `1.500.000 ₫`). */
  showFormatted?: boolean
}) {
  const fallbackId = useId()
  return (
    <span className="block w-full">
      <span className="relative block w-full">
        <input
          id={id ?? fallbackId}
          aria-label={ariaLabel}
          inputMode="numeric"
          autoComplete="off"
          disabled={disabled}
          placeholder={placeholder}
          value={groupDigits(value)}
          onChange={(event) => onChange(event.target.value.replace(/[^\d]/g, ''))}
          className={cn(
            'h-[34px] w-full rounded-[9px] border border-[#DFE7DC] bg-[#FBFCFA] pl-[10px] pr-7 text-right font-mono text-[11px] tabular-nums text-[#0B2E1F] transition-colors focus-visible:border-[#0A5C36] focus-visible:outline-none',
            className,
          )}
        />
        <span className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center text-[10.5px] text-[#8AA298]">
          ₫
        </span>
      </span>
      {showFormatted && Number(value) > 0 ? (
        <span className="mt-1 block text-right font-mono text-[10px] leading-[14px] text-[#8AA298] tabular-nums">
          = {formatVnd(Number(value))}
        </span>
      ) : null}
    </span>
  )
}
