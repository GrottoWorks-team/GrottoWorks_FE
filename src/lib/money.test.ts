// 07/12/2026 — tiền phải là số nguyên, không âm; chuỗi "10.5"/"-5"/"1e6" không được lọt qua.
import { describe, expect, it } from 'vitest'
import { MAX_MONEY, moneyField, parseMoneyDigits } from './money'

const required = moneyField({ required: 'required', invalid: 'invalid' })
const positive = moneyField({ required: 'required', invalid: 'invalid', min: 1 })

const message = (result: ReturnType<typeof required.safeParse>) =>
  result.success ? null : result.error.issues[0]?.message

describe('parseMoneyDigits', () => {
  it('chỉ nhận chuỗi chữ số', () => {
    expect(parseMoneyDigits('1000000')).toBe(1_000_000)
    expect(parseMoneyDigits('')).toBeNull()
    expect(parseMoneyDigits('10.5')).toBeNull()
    expect(parseMoneyDigits('-5')).toBeNull()
  })
})

describe('moneyField', () => {
  it('chấp nhận số nguyên không âm', () => {
    expect(required.safeParse('0').success).toBe(true)
    expect(required.safeParse('1500000').success).toBe(true)
    expect(required.safeParse(2_000_000).success).toBe(true)
  })

  it('chặn số thập phân, số âm, chữ và số quá lớn', () => {
    expect(message(required.safeParse('10.5'))).toBe('invalid')
    expect(message(required.safeParse('-5'))).toBe('invalid')
    expect(message(required.safeParse('1e6'))).toBe('invalid')
    expect(message(required.safeParse('abc'))).toBe('invalid')
    expect(message(required.safeParse(1.5))).toBe('invalid')
    expect(message(required.safeParse(String(MAX_MONEY + 1)))).toBe('invalid')
  })

  it('trống → lỗi required', () => {
    expect(message(required.safeParse(''))).toBe('required')
    expect(message(required.safeParse(undefined))).toBe('required')
  })

  it('min=1 chặn số 0 (cam kết/quyên góp tiền phải > 0)', () => {
    expect(message(positive.safeParse('0'))).toBe('invalid')
    expect(positive.safeParse('1').success).toBe(true)
  })
})
