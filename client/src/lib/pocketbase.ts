import PocketBase from 'pocketbase'

export const pb = new PocketBase(import.meta.env.VITE_PB_URL || '/')

export type TransactionType = 'expense' | 'income'
export type ColorMode = 'light' | 'dark' | 'system'
export type BudgetPeriod = 'weekly' | 'monthly' | 'yearly'

export interface BaseRecord {
  id: string
  created: string
  updated: string
}

export interface Account extends BaseRecord {
  userId: string
  name: string
  description: string
  currency: string
  icon: string
  color: string
  enabled: boolean
}

export interface Tag extends BaseRecord {
  userId: string
  name: string
  color: string
  enabled: boolean
}

export interface Category extends BaseRecord {
  userId: string
  name: string
  description: string
  color: string
  icon: string
  weight: number
  defaultAccountId?: string
  enabled: boolean
}

export interface Payee extends BaseRecord {
  userId: string
  name: string
  description: string
  enabled: boolean
}

export interface UserSettings extends BaseRecord {
  userId: string
  colorMode: ColorMode
  favCurrencies: string[]
}

export interface RecurringPlan extends BaseRecord {
  userId: string
  name: string
  description: string
  transactionName: string
  transactionDescription: string
  type: TransactionType
  amount: number
  currency: string
  accountId: string
  categoryId: string
  payeeId: string
  tagIds: string[]
  rrule: string
  nextDueDate: string
  autoCreate: boolean
  remindBefore: number
  enabled: boolean
}

export interface Template extends BaseRecord {
  userId: string
  name: string
  transactionName: string
  transactionDescription: string
  type: TransactionType
  amount: number
  currency: string
  accountId: string
  categoryId: string
  payeeId: string
  tagIds: string[]
  weight: number
  enabled: boolean
}

export interface Budget extends BaseRecord {
  userId: string
  name: string
  color?: string
  amount: number
  currency: string
  period: BudgetPeriod
  startDate: string
  categoryIds: string[]
  tagIds: string[]
  payeeIds: string[]
  accountIds: string[]
  enabled: boolean
}

export interface Transaction extends BaseRecord {
  userId: string
  type: TransactionType
  amount: number
  currency: string
  accountId: string
  accountAmount: number
  date: string
  categoryId: string
  payeeId: string
  transferGroupId: string
  transactionGroupId: string
  name: string
  description: string
  recurringPlanId: string
  attachments: string[]
  tagIds: string[]
}

const ZERO_DECIMAL_CURRENCIES = new Set([
  'BIF',
  'CLP',
  'DJF',
  'GNF',
  'ISK',
  'JPY',
  'KMF',
  'KRW',
  'PYG',
  'RWF',
  'UGX',
  'VND',
  'VUV',
  'XAF',
  'XOF',
  'XPF',
])

const THREE_DECIMAL_CURRENCIES = new Set([
  'BHD',
  'IQD',
  'JOD',
  'KWD',
  'LYD',
  'OMR',
  'TND',
])

export function getCurrencyExponent(currency: string): number {
  const code = currency.trim().toUpperCase()
  if (ZERO_DECIMAL_CURRENCIES.has(code)) return 0
  if (THREE_DECIMAL_CURRENCIES.has(code)) return 3
  return 2
}

export function toMinorUnits(majorAmount: number, currency: string): number {
  const exp = getCurrencyExponent(currency)
  const factor = 10 ** exp
  return Math.round(majorAmount * factor)
}

export function fromMinorUnits(minorAmount: number, currency: string): number {
  const exp = getCurrencyExponent(currency)
  const factor = 10 ** exp
  return minorAmount / factor
}

export function formatCurrency(
  minorAmount: number,
  currency: string,
  locale = 'zh-TW',
): string {
  const code = (currency || 'HKD').trim().toUpperCase()
  const exp = getCurrencyExponent(code)
  const major = fromMinorUnits(minorAmount, code)
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: code,
      minimumFractionDigits: exp,
      maximumFractionDigits: exp,
    }).format(major)
  } catch {
    return `${code} ${major.toFixed(exp)}`
  }
}
