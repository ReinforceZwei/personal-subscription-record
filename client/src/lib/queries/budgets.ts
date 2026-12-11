import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { pb, type Budget, type BudgetPeriod } from '../pocketbase'
import { buildQueryString, getCurrentUserId, queryKeys } from './keys'

export interface BudgetProgressItem {
  budgetId: string
  name: string
  color?: string
  amount: number
  currency: string
  period: BudgetPeriod
  windowStart: string
  windowEnd: string
  spent: number
  remaining: number
  percent: number
  transactionCount: number
}

export interface BudgetProgressResponse {
  asOf: string
  items: BudgetProgressItem[]
}

export function useBudgetProgress(options?: {
  budgetId?: string
  asOf?: string
}) {
  return useQuery({
    queryKey: [...queryKeys.budgets, 'progress', options ?? {}],
    queryFn: () =>
      pb.send<BudgetProgressResponse>(
        `/api/budgets/progress${buildQueryString({
          budgetId: options?.budgetId,
          asOf: options?.asOf,
        })}`,
        { method: 'GET' },
      ),
  })
}

export function useBudgets() {
  return useQuery({
    queryKey: queryKeys.budgets,
    queryFn: () =>
      pb.collection('budgets').getFullList<Budget>({
        sort: '+name',
      }),
  })
}

export type BudgetInput = Omit<Budget, 'id' | 'created' | 'updated' | 'userId'>

export function useCreateBudget() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (input: BudgetInput) => {
      const userId = getCurrentUserId()
      return pb.collection('budgets').create<Budget>({
        ...input,
        userId,
      })
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.budgets })
    },
  })
}

export function useUpdateBudget() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (vars: { id: string; input: Partial<BudgetInput> }) =>
      pb.collection('budgets').update<Budget>(vars.id, vars.input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.budgets })
    },
  })
}

export function useDeleteBudget() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (id: string) => {
      await pb.collection('budgets').delete(id)
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.budgets })
    },
  })
}
