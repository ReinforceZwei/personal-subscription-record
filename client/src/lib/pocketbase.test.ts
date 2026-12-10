import { describe, expect, it } from 'vitest'
import {
  formatCurrency,
  fromMinorUnits,
  getCurrencyExponent,
  toMinorUnits,
} from './pocketbase'

describe('currency minor-unit helpers', () => {
  it('returns correct exponents for 0, 2, and 3 decimal currencies', () => {
    expect(getCurrencyExponent('JPY')).toBe(0)
    expect(getCurrencyExponent('krw')).toBe(0)
    expect(getCurrencyExponent('HKD')).toBe(2)
    expect(getCurrencyExponent('USD')).toBe(2)
    expect(getCurrencyExponent('KWD')).toBe(3)
  })

  it('converts between major and minor units accurately', () => {
    expect(toMinorUnits(12.34, 'USD')).toBe(1234)
    expect(toMinorUnits(1200, 'JPY')).toBe(1200)
    expect(toMinorUnits(1.234, 'KWD')).toBe(1234)

    expect(fromMinorUnits(1234, 'USD')).toBe(12.34)
    expect(fromMinorUnits(1200, 'JPY')).toBe(1200)
    expect(fromMinorUnits(1234, 'KWD')).toBe(1.234)
  })

  it('formats minor amounts as localized currency strings', () => {
    const jpy = formatCurrency(1200, 'JPY', 'en-US')
    expect(jpy).toContain('1,200')

    const usd = formatCurrency(450, 'USD', 'en-US')
    expect(usd).toContain('4.50')
  })
})
