import { describe, expect, it } from 'vitest'
import {
  CALC_DEST_CURRENCY_KEY,
  CALC_SOURCE_CURRENCY_KEY,
  convertCurrency,
  orderCurrencies,
  readStoredCurrency,
  resolveCalculatorCurrencies,
  saveCalculatorCurrency,
  type StorageLike,
} from './currencies'

function createMemoryStorage(
  initial: Record<string, string> = {},
): StorageLike {
  const map = new Map<string, string>(Object.entries(initial))
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value)
    },
  }
}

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

describe('calculator currency persistence helpers', () => {
  it('reads both plain and JSON-quoted currency values from storage', () => {
    const storage = createMemoryStorage({
      [CALC_SOURCE_CURRENCY_KEY]: '"usd"',
      [CALC_DEST_CURRENCY_KEY]: 'twd',
    })
    expect(readStoredCurrency(CALC_SOURCE_CURRENCY_KEY, storage)).toBe('USD')
    expect(readStoredCurrency(CALC_DEST_CURRENCY_KEY, storage)).toBe('TWD')
  })

  it('persists and restores last selected currencies across reloads', () => {
    const storage = createMemoryStorage()
    saveCalculatorCurrency(CALC_SOURCE_CURRENCY_KEY, 'eur', storage)
    saveCalculatorCurrency(CALC_DEST_CURRENCY_KEY, 'twd', storage)

    expect(
      resolveCalculatorCurrencies({
        favCurrencies: ['HKD', 'JPY'],
        storage,
      }),
    ).toEqual({ source: 'EUR', dest: 'TWD' })
  })

  it('prefers explicit initial currencies over stored ones and falls back to favCurrencies/defaults', () => {
    const storage = createMemoryStorage({
      [CALC_SOURCE_CURRENCY_KEY]: 'EUR',
      [CALC_DEST_CURRENCY_KEY]: 'GBP',
    })

    expect(
      resolveCalculatorCurrencies({
        initialFromCurrency: 'USD',
        initialToCurrency: 'TWD',
        favCurrencies: ['HKD', 'JPY'],
        storage,
      }),
    ).toEqual({ source: 'USD', dest: 'TWD' })

    const emptyStorage = createMemoryStorage()
    expect(
      resolveCalculatorCurrencies({
        favCurrencies: ['TWD', 'USD'],
        storage: emptyStorage,
      }),
    ).toEqual({ source: 'TWD', dest: 'USD' })

    expect(
      resolveCalculatorCurrencies({
        storage: emptyStorage,
      }),
    ).toEqual({ source: 'HKD', dest: 'JPY' })
  })
})
