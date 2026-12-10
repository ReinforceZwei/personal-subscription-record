import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  pb,
  type Account,
  type Category,
  type Payee,
  type RecurringPlan,
  type Tag,
  type Template,
  type Transaction,
  type UserSettings,
} from './pocketbase'
import { fetchCurrencyRates } from './currencies'
import {
  buildRecordFormData,
  buildSingleTransactionPayload,
  buildTransferPayloads,
  type SingleTransactionInput,
  type TransferTransactionInput,
} from './transaction'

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

export function useAccounts() {
  return useQuery({
    queryKey: queryKeys.accounts,
    queryFn: () =>
      pb.collection('accounts').getFullList<Account>({
        sort: '+name',
      }),
  })
}

export function useCategories() {
  return useQuery({
    queryKey: queryKeys.categories,
    queryFn: () =>
      pb.collection('categories').getFullList<Category>({
        sort: '+weight,+name',
      }),
  })
}

export function useTags() {
  return useQuery({
    queryKey: queryKeys.tags,
    queryFn: () =>
      pb.collection('tags').getFullList<Tag>({
        sort: '+name',
      }),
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

export function useTemplates() {
  return useQuery({
    queryKey: queryKeys.templates,
    queryFn: () =>
      pb.collection('templates').getFullList<Template>({
        sort: '+weight,+name',
      }),
  })
}

export function useUserSettings() {
  return useQuery({
    queryKey: queryKeys.userSettings,
    queryFn: async () => {
      const list = await pb
        .collection('userSettings')
        .getList<UserSettings>(1, 1)
      return list.items[0] ?? null
    },
  })
}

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

export function useCurrencyRates() {
  return useQuery({
    queryKey: queryKeys.currencyRates,
    queryFn: fetchCurrencyRates,
    staleTime: 60 * 60 * 1000,
  })
}

export interface CreateSingleTxMutationVars {
  kind: 'single'
  input: Omit<SingleTransactionInput, 'userId'>
  attachments?: File[]
}

export interface CreateTransferTxMutationVars {
  kind: 'transfer'
  input: Omit<TransferTransactionInput, 'userId'>
  attachments?: File[]
}

export type CreateTransactionVars =
  | CreateSingleTxMutationVars
  | CreateTransferTxMutationVars

export function useCreateTransaction() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (vars: CreateTransactionVars): Promise<Transaction[]> => {
      const userId = getCurrentUserId()
      const attachments = vars.attachments ?? []

      if (vars.kind === 'single') {
        const payload = buildSingleTransactionPayload({
          ...vars.input,
          userId,
        })
        const body = buildRecordFormData(payload, attachments)
        const created = await pb
          .collection('transactions')
          .create<Transaction>(body)
        return [created]
      }

      const [expensePayload, incomePayload] = buildTransferPayloads({
        ...vars.input,
        userId,
      })

      const expenseBody = buildRecordFormData(expensePayload, attachments)
      const expenseTx = await pb
        .collection('transactions')
        .create<Transaction>(expenseBody)

      try {
        const incomeTx = await pb
          .collection('transactions')
          .create<Transaction>(incomePayload)
        return [expenseTx, incomeTx]
      } catch (err) {
        // Best-effort rollback of first leg if second leg fails
        await pb
          .collection('transactions')
          .delete(expenseTx.id)
          .catch(() => {})
        throw err
      }
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.transactions })
      void queryClient.invalidateQueries({ queryKey: queryKeys.accounts })
      void queryClient.invalidateQueries({ queryKey: queryKeys.analytics })
      void queryClient.invalidateQueries({ queryKey: queryKeys.budgets })
    },
  })
}

export function useCreatePayee() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (name: string) => {
      const userId = getCurrentUserId()
      return pb.collection('payees').create<Payee>({
        userId,
        name: name.trim(),
        description: '',
        enabled: true,
      })
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.payees })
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
