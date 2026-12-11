import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { pb, type RecurringPlan, type Transaction } from '../pocketbase'
import { getCurrentUserId, queryKeys } from './keys'

export function useReminders() {
  return useQuery({
    queryKey: queryKeys.reminders,
    queryFn: async () => {
      const res = await pb.send<{ items: RecurringPlan[] }>(
        '/api/recurring/reminders',
        { method: 'GET' },
      )
      return res.items ?? []
    },
  })
}

export function useRecurringPlans() {
  return useQuery({
    queryKey: queryKeys.recurringPlans,
    queryFn: () =>
      pb.collection('recurringPlans').getFullList<RecurringPlan>({
        sort: '+nextDueDate,+name',
      }),
  })
}

export type RecurringPlanInput = Omit<
  RecurringPlan,
  'id' | 'created' | 'updated' | 'userId'
>

export function useCreateRecurringPlan() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (input: RecurringPlanInput) => {
      const userId = getCurrentUserId()
      return pb.collection('recurringPlans').create<RecurringPlan>({
        ...input,
        userId,
      })
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.recurringPlans })
      void queryClient.invalidateQueries({ queryKey: queryKeys.reminders })
    },
  })
}

export function useUpdateRecurringPlan() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (vars: {
      id: string
      input: Partial<RecurringPlanInput>
    }) => {
      return pb
        .collection('recurringPlans')
        .update<RecurringPlan>(vars.id, vars.input)
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.recurringPlans })
      void queryClient.invalidateQueries({ queryKey: queryKeys.reminders })
    },
  })
}

export function useDeleteRecurringPlan() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (id: string) => {
      await pb.collection('recurringPlans').delete(id)
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.recurringPlans })
      void queryClient.invalidateQueries({ queryKey: queryKeys.reminders })
    },
  })
}

export function useConfirmRecurringPlan() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (vars: {
      id: string
      amount?: number
      date?: string
      accountAmount?: number
    }) => {
      const { id, ...body } = vars
      return pb.send<{ transaction: Transaction; plan: RecurringPlan }>(
        `/api/recurring/${id}/confirm`,
        {
          method: 'POST',
          body,
        },
      )
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.reminders })
      void queryClient.invalidateQueries({ queryKey: queryKeys.recurringPlans })
      void queryClient.invalidateQueries({ queryKey: queryKeys.transactions })
      void queryClient.invalidateQueries({ queryKey: queryKeys.analytics })
      void queryClient.invalidateQueries({ queryKey: queryKeys.budgets })
    },
  })
}
