import type { BudgetPeriod } from '@/lib/pocketbase'

export const BUDGET_PERIOD_LABELS: Record<BudgetPeriod, string> = {
  weekly: '每週',
  monthly: '每月',
  yearly: '每年',
}
