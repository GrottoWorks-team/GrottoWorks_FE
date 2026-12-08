// 07/12/2026: tiền VNĐ dùng chung — CHỈ số nguyên, KHÔNG âm.
// `MoneyInput` chỉ trả chuỗi chữ số; schema bên dưới chặn thêm trường hợp form khác
// truyền lên `10.5`, `-5`, `1e6` hay chữ → lỗi `invalid` thay vì âm thầm làm tròn.
import { z } from 'zod'

/** Số tiền tối đa cho phép (999 tỷ) — chặn nhập nhầm số quá lớn. */
export const MAX_MONEY = 999_999_999_999

/** Chuỗi chỉ gồm chữ số (MoneyInput trả về) → number; trống/không hợp lệ → null. */
export function parseMoneyDigits(raw: string | null | undefined): number | null {
  const text = (raw ?? '').trim()
  return /^\d+$/.test(text) ? Number(text) : null
}

/**
 * Schema tiền cho react-hook-form:
 * - trống → lỗi `required`;
 * - chỉ số nguyên ≥ `min` (mặc định 0) → `10.5`, `-5`, chữ đều lỗi `invalid`.
 */
export function moneyField(messages: { required: string; invalid: string; min?: number }) {
  const min = messages.min ?? 0
  return z.preprocess(
    (value) => {
      if (value === '' || value == null) return undefined
      if (typeof value === 'string') return parseMoneyDigits(value) ?? Number.NaN
      return value
    },
    z
      .number({ required_error: messages.required, invalid_type_error: messages.invalid })
      .int(messages.invalid)
      .min(min, messages.invalid)
      .max(MAX_MONEY, messages.invalid),
  )
}
