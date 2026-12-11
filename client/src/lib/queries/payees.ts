import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { pb, type Payee } from '../pocketbase'
import { buildQueryString, getCurrentUserId, queryKeys } from './keys'

export interface PayeeSuggestionItem {
  id: string
  name: string
  description: string
  count: number
  lastUsed: string
}

export interface PayeeSuggestionsResponse {
  items: PayeeSuggestionItem[]
}

export function usePayeeSuggestions(categoryId?: string) {
  return useQuery({
    queryKey: [...queryKeys.payees, 'suggestions', categoryId ?? ''],
    queryFn: () =>
      pb.send<PayeeSuggestionsResponse>(
        `/api/payees/suggestions${buildQueryString({
          categoryId: categoryId || undefined,
        })}`,
        { method: 'GET' },
      ),
  })
}

export function usePayees() {
  return useQuery({
    queryKey: queryKeys.payees,
    queryFn: () =>
      pb.collection('payees').getFullList<Payee>({
        sort: '+name',
      }),
  })
}

export type PayeeInput = Omit<Payee, 'id' | 'created' | 'updated' | 'userId'>

export function useCreatePayee() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (input: string | PayeeInput) => {
      const userId = getCurrentUserId()
      const payload =
        typeof input === 'string'
          ? {
              name: input.trim(),
              description: '',
              enabled: true,
            }
          : {
              ...input,
              name: input.name.trim(),
            }
      return pb.collection('payees').create<Payee>({
        ...payload,
        userId,
      })
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.payees })
    },
  })
}

export function useUpdatePayee() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (vars: { id: string; input: Partial<PayeeInput> }) =>
      pb.collection('payees').update<Payee>(vars.id, {
        ...vars.input,
        ...(vars.input.name !== undefined
          ? { name: vars.input.name.trim() }
          : {}),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.payees })
    },
  })
}

export function useDeletePayee() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (id: string) => {
      await pb.collection('payees').delete(id)
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.payees })
    },
  })
}
