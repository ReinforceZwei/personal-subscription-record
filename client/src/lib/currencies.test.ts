import { describe, expect, it } from 'vitest'
import { convertCurrency, orderCurrencies } from './currencies'

describe('currency ordering and conversion helpers', () => {
  it('places favCurrencies at the top without duplicates and normalizes casing', () => {
    const ordered = orderCurrencies(['jpy', 'HKD', 'jpy', 'usd'])
    expect(ordered.slice(0, 3).map((c) => c.code)).toEqual([
      'JPY',
      'HKD',
      'USD',
    ])
    // Ensures no duplicates of JPY/HKD/USD later in list
    const codes = ordered.map((c) => c.code)
    expect(new Set(codes).size).toBe(codes.length)
  })

  it('includes extra unknown currency codes if provided', () => {
    const ordered = orderCurrencies(['HKD'], ['XYZ'])
    expect(ordered[0]?.code).toBe('HKD')
    expect(ordered[1]?.code).toBe('XYZ')
  })

  it('converts between currencies using base rates', () => {
    const rates = {
      usd: 1,
      hkd: 7.8,
      jpy: 150,
    }
    expect(convertCurrency(10, 'USD', 'HKD', rates)).toBeCloseTo(78, 5)
    expect(convertCurrency(78, 'HKD', 'JPY', rates)).toBeCloseTo(1500, 5)
    expect(convertCurrency(100, 'JPY', 'JPY', rates)).toBe(100)
    expect(convertCurrency(0, 'USD', 'HKD', rates)).toBe(0)
    expect(convertCurrency(10, 'USD', 'UNKNOWN', rates)).toBe(0)
  })
})
