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
  type TransactionType,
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

export interface TransactionFilters {
  search?: string
  type?: TransactionType | ''
  accountId?: string
  categoryId?: string
  tagId?: string
  payeeId?: string
  dateFrom?: string
  dateTo?: string
}

export function buildTransactionsFilter(
  filters: TransactionFilters = {},
): string {
  const clauses: string[] = []
  const params: Record<string, string> = {}

  if (filters.type) {
    clauses.push('type = {:type}')
    params.type = filters.type
  }
  if (filters.accountId) {
    clauses.push('accountId = {:accountId}')
    params.accountId = filters.accountId
  }
  if (filters.categoryId) {
    clauses.push('categoryId = {:categoryId}')
    params.categoryId = filters.categoryId
  }
  if (filters.payeeId) {
    clauses.push('payeeId = {:payeeId}')
    params.payeeId = filters.payeeId
  }
  if (filters.tagId) {
    clauses.push('tagIds ~ {:tagId}')
    params.tagId = filters.tagId
  }
  if (filters.dateFrom) {
    clauses.push('date >= {:dateFrom}')
    params.dateFrom = new Date(`${filters.dateFrom}T00:00:00`).toISOString()
  }
  if (filters.dateTo) {
    clauses.push('date <= {:dateTo}')
    params.dateTo = new Date(`${filters.dateTo}T23:59:59.999`).toISOString()
  }
  if (filters.search?.trim()) {
    clauses.push('(name ~ {:search} || description ~ {:search})')
    params.search = filters.search.trim()
  }

  if (clauses.length === 0) return ''
  return pb.filter(clauses.join(' && '), params)
}

export function useTransactions(filters: TransactionFilters = {}) {
  const filter = buildTransactionsFilter(filters)
  return useQuery({
    queryKey: [...queryKeys.transactions, filters],
    queryFn: () =>
      pb.collection('transactions').getFullList<Transaction>({
        sort: '-date,-created',
        ...(filter ? { filter } : {}),
      }),
  })
}

export function useUpdateTransaction() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (vars: {
      id: string
      input: Omit<SingleTransactionInput, 'userId'>
      attachments?: File[]
      removedAttachments?: string[]
      preserveGroupIds?: {
        transferGroupId?: string
        transactionGroupId?: string
        recurringPlanId?: string
      }
    }): Promise<Transaction> => {
      const userId = getCurrentUserId()
      const payload = buildSingleTransactionPayload({
        ...vars.input,
        userId,
      })
      if (vars.preserveGroupIds) {
        payload.transferGroupId = vars.preserveGroupIds.transferGroupId ?? ''
        payload.transactionGroupId =
          vars.preserveGroupIds.transactionGroupId ?? ''
        payload.recurringPlanId = vars.preserveGroupIds.recurringPlanId ?? ''
      }
      const body = buildRecordFormData(
        payload,
        vars.attachments ?? [],
        vars.removedAttachments ?? [],
      )
      return pb.collection('transactions').update<Transaction>(vars.id, body)
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.transactions })
      void queryClient.invalidateQueries({ queryKey: queryKeys.accounts })
      void queryClient.invalidateQueries({ queryKey: queryKeys.analytics })
      void queryClient.invalidateQueries({ queryKey: queryKeys.budgets })
    },
  })
}

export function useDeleteTransaction() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (id: string) => {
      await pb.collection('transactions').delete(id)
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.transactions })
      void queryClient.invalidateQueries({ queryKey: queryKeys.accounts })
      void queryClient.invalidateQueries({ queryKey: queryKeys.analytics })
      void queryClient.invalidateQueries({ queryKey: queryKeys.budgets })
    },
  })
}

export function useCreateReimbursement() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (vars: {
      originalTx: Transaction
      input: Omit<SingleTransactionInput, 'userId' | 'type' | 'transactionGroupId'>
      attachments?: File[]
    }): Promise<{ originalTx: Transaction; reimbursementTx: Transaction }> => {
      const userId = getCurrentUserId()
      const groupId =
        vars.originalTx.transactionGroupId || crypto.randomUUID()

      const payload = buildSingleTransactionPayload({
        ...vars.input,
        userId,
        type: 'income',
        transactionGroupId: groupId,
      })
      const body = buildRecordFormData(payload, vars.attachments ?? [])
      const reimbursementTx = await pb
        .collection('transactions')
        .create<Transaction>(body)

      let updatedOriginal = vars.originalTx
      if (!vars.originalTx.transactionGroupId) {
        try {
          updatedOriginal = await pb
            .collection('transactions')
            .update<Transaction>(vars.originalTx.id, {
              transactionGroupId: groupId,
            })
        } catch (err) {
          await pb
            .collection('transactions')
            .delete(reimbursementTx.id)
            .catch(() => {})
          throw err
        }
      }

      return { originalTx: updatedOriginal, reimbursementTx }
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.transactions })
      void queryClient.invalidateQueries({ queryKey: queryKeys.accounts })
      void queryClient.invalidateQueries({ queryKey: queryKeys.analytics })
      void queryClient.invalidateQueries({ queryKey: queryKeys.budgets })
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
