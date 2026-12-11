export interface CurrencyInfo {
  code: string
  name: string
  symbol: string
}

export const COMMON_CURRENCIES: CurrencyInfo[] = [
  { code: 'HKD', name: '港幣 (HKD)', symbol: 'HK$' },
  { code: 'USD', name: '美元 (USD)', symbol: '$' },
  { code: 'TWD', name: '新台幣 (TWD)', symbol: 'NT$' },
  { code: 'JPY', name: '日圓 (JPY)', symbol: '¥' },
  { code: 'CNY', name: '人民幣 (CNY)', symbol: 'CN¥' },
  { code: 'EUR', name: '歐元 (EUR)', symbol: '€' },
  { code: 'GBP', name: '英鎊 (GBP)', symbol: '£' },
  { code: 'KRW', name: '韓元 (KRW)', symbol: '₩' },
  { code: 'SGD', name: '新加坡幣 (SGD)', symbol: 'S$' },
  { code: 'AUD', name: '澳幣 (AUD)', symbol: 'A$' },
  { code: 'CAD', name: '加幣 (CAD)', symbol: 'CA$' },
  { code: 'CHF', name: '瑞士法郎 (CHF)', symbol: 'CHF' },
  { code: 'THB', name: '泰銖 (THB)', symbol: '฿' },
  { code: 'MYR', name: '馬來西亞令吉 (MYR)', symbol: 'RM' },
  { code: 'MOP', name: '澳門幣 (MOP)', symbol: 'MOP$' },
  { code: 'VND', name: '越南盾 (VND)', symbol: '₫' },
  { code: 'PHP', name: '菲律賓比索 (PHP)', symbol: '₱' },
  { code: 'IDR', name: '印尼盾 (IDR)', symbol: 'Rp' },
  { code: 'INR', name: '印度盧比 (INR)', symbol: '₹' },
  { code: 'NZD', name: '紐西蘭幣 (NZD)', symbol: 'NZ$' },
  { code: 'KWD', name: '科威特第納爾 (KWD)', symbol: 'KD' },
  { code: 'BHD', name: '巴林第納爾 (BHD)', symbol: 'BD' },
  { code: 'AED', name: '阿聯酋迪拉姆 (AED)', symbol: 'AED' },
  { code: 'SEK', name: '瑞典克朗 (SEK)', symbol: 'kr' },
  { code: 'NOK', name: '挪威克朗 (NOK)', symbol: 'kr' },
  { code: 'DKK', name: '丹麥克朗 (DKK)', symbol: 'kr' },
  { code: 'PLN', name: '波蘭茲羅提 (PLN)', symbol: 'zł' },
  { code: 'TRY', name: '土耳其里拉 (TRY)', symbol: '₺' },
  { code: 'ZAR', name: '南非蘭特 (ZAR)', symbol: 'R' },
  { code: 'MXN', name: '墨西哥比索 (MXN)', symbol: 'MX$' },
  { code: 'BRL', name: '巴西雷亞爾 (BRL)', symbol: 'R$' },
]

export const CURRENCY_MAP: Record<string, CurrencyInfo> = Object.fromEntries(
  COMMON_CURRENCIES.map((c) => [c.code, c]),
)

export function getCurrencyInfo(code: string): CurrencyInfo {
  const upper = code.trim().toUpperCase()
  return (
    CURRENCY_MAP[upper] ?? {
      code: upper,
      name: upper,
      symbol: upper,
    }
  )
}

/**
 * Orders currencies with `favCurrencies` placed first (deduped, preserving order),
 * followed by all remaining known currencies.
 */
export function orderCurrencies(
  favCurrencies: string[] = [],
  extraCodes: string[] = [],
): CurrencyInfo[] {
  const seen = new Set<string>()
  const ordered: CurrencyInfo[] = []

  for (const raw of favCurrencies) {
    const code = raw.trim().toUpperCase()
    if (!code || seen.has(code)) continue
    seen.add(code)
    ordered.push(getCurrencyInfo(code))
  }

  for (const raw of extraCodes) {
    const code = raw.trim().toUpperCase()
    if (!code || seen.has(code)) continue
    seen.add(code)
    ordered.push(getCurrencyInfo(code))
  }

  for (const info of COMMON_CURRENCIES) {
    if (seen.has(info.code)) continue
    seen.add(info.code)
    ordered.push(info)
  }

  return ordered
}

export interface CurrencyRateCache {
  date: string
  base: string
  rates: Record<string, number>
}

const CURRENCY_CACHE_KEY = 'ssrs_currency_rates_v2'
const CACHE_TTL_MS = 2 * 24 * 60 * 60 * 1000

export async function fetchCurrencyRates(): Promise<CurrencyRateCache> {
  if (typeof localStorage !== 'undefined') {
    const cached = localStorage.getItem(CURRENCY_CACHE_KEY)
    if (cached) {
      try {
        const parsed = JSON.parse(cached) as CurrencyRateCache
        const age = Date.now() - new Date(parsed.date).getTime()
        if (Number.isFinite(age) && age < CACHE_TTL_MS && parsed.rates) {
          return parsed
        }
      } catch {
        // ignore invalid cache
      }
    }
  }

  const base = 'usd'
  const primaryUrl = `https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/${base}.min.json`
  const fallbackUrl = `https://latest.currency-api.pages.dev/v1/currencies/${base}.min.json`

  let data: Record<string, Record<string, number>>
  try {
    const res = await fetch(primaryUrl)
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    data = (await res.json()) as Record<string, Record<string, number>>
  } catch {
    const res = await fetch(fallbackUrl)
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    data = (await res.json()) as Record<string, Record<string, number>>
  }

  const result: CurrencyRateCache = {
    date: new Date().toISOString(),
    base,
    rates: data[base] ?? {},
  }

  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(CURRENCY_CACHE_KEY, JSON.stringify(result))
  }

  return result
}

export function convertCurrency(
  amount: number,
  fromCurrency: string,
  toCurrency: string,
  rates: Record<string, number>,
): number {
  if (!Number.isFinite(amount) || amount === 0) return 0
  const from = fromCurrency.trim().toLowerCase()
  const to = toCurrency.trim().toLowerCase()
  if (!from || !to) return 0
  if (from === to) return amount

  const fromRate = rates[from]
  const toRate = rates[to]
  if (!fromRate || !toRate) return 0

  return (amount / fromRate) * toRate
}

export const CALC_SOURCE_CURRENCY_KEY = 'calc_last_currency_source'
export const CALC_DEST_CURRENCY_KEY = 'calc_last_currency_dest'

export type StorageLike = Pick<Storage, 'getItem' | 'setItem'>

function getDefaultStorage(): StorageLike | undefined {
  return typeof localStorage !== 'undefined' ? localStorage : undefined
}

export function readStoredCurrency(
  key: string,
  storage: StorageLike | undefined = getDefaultStorage(),
): string {
  if (!storage) return ''
  try {
    const raw = storage.getItem(key)
    if (!raw) return ''
    let value = raw
    if (raw.startsWith('"')) {
      const parsed: unknown = JSON.parse(raw)
      if (typeof parsed !== 'string') return ''
      value = parsed
    }
    return value.trim().toUpperCase()
  } catch {
    return ''
  }
}

export function saveCalculatorCurrency(
  key: string,
  currency: string,
  storage: StorageLike | undefined = getDefaultStorage(),
): void {
  if (!storage) return
  const normalized = currency.trim().toUpperCase()
  if (!normalized) return
  try {
    storage.setItem(key, normalized)
  } catch {
    // ignore storage quota/access errors
  }
}

export function resolveCalculatorCurrencies(options: {
  initialFromCurrency?: string
  initialToCurrency?: string
  favCurrencies?: string[]
  storage?: StorageLike
}): { source: string; dest: string } {
  const {
    initialFromCurrency,
    initialToCurrency,
    favCurrencies = [],
    storage = getDefaultStorage(),
  } = options

  const storedSource = readStoredCurrency(CALC_SOURCE_CURRENCY_KEY, storage)
  const storedDest = readStoredCurrency(CALC_DEST_CURRENCY_KEY, storage)

  const source =
    initialFromCurrency?.trim().toUpperCase() ||
    storedSource ||
    favCurrencies[0]?.trim().toUpperCase() ||
    'HKD'

  const dest =
    initialToCurrency?.trim().toUpperCase() ||
    storedDest ||
    favCurrencies[1]?.trim().toUpperCase() ||
    'JPY'

  return { source, dest }
}
