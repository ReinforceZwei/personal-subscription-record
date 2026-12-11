import { pb } from '../pocketbase'

export const queryKeys = {
  accounts: ['accounts'] as const,
  categories: ['categories'] as const,
  tags: ['tags'] as const,
  payees: ['payees'] as const,
  templates: ['templates'] as const,
  userSettings: ['userSettings'] as const,
  reminders: ['reminders'] as const,
  transactions: ['transactions'] as const,
  recurringPlans: ['recurringPlans'] as const,
  budgets: ['budgets'] as const,
  analytics: ['analytics'] as const,
  currencyRates: ['currencyRates'] as const,
}

export function getCurrentUserId(): string {
  const id = pb.authStore.record?.id
  if (!id) {
    throw new Error('尚未登入')
  }
  return id
}

export function buildQueryString(
  params: Record<string, string | undefined>,
): string {
  const sp = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) {
    if (v && v.trim() !== '') {
      sp.set(k, v.trim())
    }
  }
  const qs = sp.toString()
  return qs ? `?${qs}` : ''
}
