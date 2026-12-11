import { useQuery } from '@tanstack/react-query'
import { pb } from '../pocketbase'
import { buildQueryString, queryKeys } from './keys'

export interface AnalyticsFilter {
  from?: string
  to?: string
  accountId?: string
  categoryId?: string
  tagId?: string
  payeeId?: string
  currency?: string
}

export interface CurrencyTotals {
  currency: string
  income: number
  expense: number
  net: number
  count: number
}

export interface AnalyticsSummaryResponse {
  from: string
  to: string
  byCurrency: CurrencyTotals[]
}

export function useAnalyticsSummary(filters: AnalyticsFilter = {}) {
  return useQuery({
    queryKey: [...queryKeys.analytics, 'summary', filters],
    queryFn: () =>
      pb.send<AnalyticsSummaryResponse>(
        `/api/analytics/summary${buildQueryString({ ...filters })}`,
        { method: 'GET' },
      ),
  })
}

export interface MonthTotals {
  month: string
  currency: string
  income: number
  expense: number
  net: number
  count: number
}

export interface AnalyticsByMonthResponse {
  from: string
  to: string
  items: MonthTotals[]
}

export function useAnalyticsByMonth(filters: AnalyticsFilter = {}) {
  return useQuery({
    queryKey: [...queryKeys.analytics, 'by-month', filters],
    queryFn: () =>
      pb.send<AnalyticsByMonthResponse>(
        `/api/analytics/by-month${buildQueryString({ ...filters })}`,
        { method: 'GET' },
      ),
  })
}

export interface CategoryTotals {
  categoryId: string
  categoryName: string
  color: string
  icon: string
  currency: string
  income: number
  expense: number
  net: number
  count: number
}

export interface AnalyticsByCategoryResponse {
  from: string
  to: string
  items: CategoryTotals[]
}

export function useAnalyticsByCategory(filters: AnalyticsFilter = {}) {
  return useQuery({
    queryKey: [...queryKeys.analytics, 'by-category', filters],
    queryFn: () =>
      pb.send<AnalyticsByCategoryResponse>(
        `/api/analytics/by-category${buildQueryString({ ...filters })}`,
        { method: 'GET' },
      ),
  })
}
