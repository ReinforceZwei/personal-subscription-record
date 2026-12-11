import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { pb, type Account } from '../pocketbase'
import { getCurrentUserId, queryKeys } from './keys'

export function useAccounts() {
  return useQuery({
    queryKey: queryKeys.accounts,
    queryFn: () =>
      pb.collection('accounts').getFullList<Account>({
        sort: '+name',
      }),
  })
}

export type AccountInput = Omit<
  Account,
  'id' | 'created' | 'updated' | 'userId'
>

export function useCreateAccount() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (input: AccountInput) => {
      const userId = getCurrentUserId()
      return pb.collection('accounts').create<Account>({
        ...input,
        userId,
      })
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.accounts })
    },
  })
}

export function useUpdateAccount() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (vars: { id: string; input: Partial<AccountInput> }) =>
      pb.collection('accounts').update<Account>(vars.id, vars.input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.accounts })
      void queryClient.invalidateQueries({ queryKey: queryKeys.analytics })
      void queryClient.invalidateQueries({ queryKey: queryKeys.budgets })
    },
  })
}

export function useDeleteAccount() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (id: string) => {
      await pb.collection('accounts').delete(id)
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.accounts })
      void queryClient.invalidateQueries({ queryKey: queryKeys.analytics })
      void queryClient.invalidateQueries({ queryKey: queryKeys.budgets })
    },
  })
}
