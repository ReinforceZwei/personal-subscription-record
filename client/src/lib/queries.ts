import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  pb,
  type Account,
  type Budget,
  type BudgetPeriod,
  type Category,
  type ColorMode,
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

// ---------------------------------------------------------------------------
// Analytics
// ---------------------------------------------------------------------------

export interface AnalyticsFilter {
  from?: string
  to?: string
  accountId?: string
  categoryId?: string
  tagId?: string
  payeeId?: string
  currency?: string
}

function buildQueryString(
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

// ---------------------------------------------------------------------------
// Budgets
// ---------------------------------------------------------------------------

export interface BudgetProgressItem {
  budgetId: string
  name: string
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

// ---------------------------------------------------------------------------
// Accounts CRUD
// ---------------------------------------------------------------------------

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

// ---------------------------------------------------------------------------
// Categories CRUD
// ---------------------------------------------------------------------------

export type CategoryInput = Omit<
  Category,
  'id' | 'created' | 'updated' | 'userId'
>

export function useCreateCategory() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (input: CategoryInput) => {
      const userId = getCurrentUserId()
      return pb.collection('categories').create<Category>({
        ...input,
        userId,
      })
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.categories })
    },
  })
}

export function useUpdateCategory() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (vars: {
      id: string
      input: Partial<CategoryInput>
    }) => pb.collection('categories').update<Category>(vars.id, vars.input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.categories })
      void queryClient.invalidateQueries({ queryKey: queryKeys.analytics })
    },
  })
}

export function useDeleteCategory() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (id: string) => {
      await pb.collection('categories').delete(id)
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.categories })
      void queryClient.invalidateQueries({ queryKey: queryKeys.analytics })
    },
  })
}

// ---------------------------------------------------------------------------
// Tags CRUD
// ---------------------------------------------------------------------------

export type TagInput = Omit<Tag, 'id' | 'created' | 'updated' | 'userId'>

export function useCreateTag() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (input: TagInput) => {
      const userId = getCurrentUserId()
      return pb.collection('tags').create<Tag>({
        ...input,
        name: input.name.trim(),
        userId,
      })
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.tags })
    },
  })
}

export function useUpdateTag() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (vars: { id: string; input: Partial<TagInput> }) =>
      pb.collection('tags').update<Tag>(vars.id, {
        ...vars.input,
        ...(vars.input.name !== undefined
          ? { name: vars.input.name.trim() }
          : {}),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.tags })
    },
  })
}

export function useDeleteTag() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (id: string) => {
      await pb.collection('tags').delete(id)
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.tags })
    },
  })
}

// ---------------------------------------------------------------------------
// Payees Update / Delete
// ---------------------------------------------------------------------------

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

// ---------------------------------------------------------------------------
// Templates CRUD
// ---------------------------------------------------------------------------

export type TemplateInput = Omit<
  Template,
  'id' | 'created' | 'updated' | 'userId'
>

export function useCreateTemplate() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (input: TemplateInput) => {
      const userId = getCurrentUserId()
      return pb.collection('templates').create<Template>({
        ...input,
        userId,
      })
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.templates })
    },
  })
}

export function useUpdateTemplate() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (vars: {
      id: string
      input: Partial<TemplateInput>
    }) => pb.collection('templates').update<Template>(vars.id, vars.input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.templates })
    },
  })
}

export function useDeleteTemplate() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (id: string) => {
      await pb.collection('templates').delete(id)
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.templates })
    },
  })
}

// ---------------------------------------------------------------------------
// User Settings
// ---------------------------------------------------------------------------

export function useUpdateUserSettings() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (vars: {
      id?: string
      colorMode?: ColorMode
      favCurrencies?: string[]
    }) => {
      const userId = getCurrentUserId()
      if (vars.id) {
        const payload: Partial<Pick<UserSettings, 'colorMode' | 'favCurrencies'>> =
          {}
        if (vars.colorMode !== undefined) payload.colorMode = vars.colorMode
        if (vars.favCurrencies !== undefined)
          payload.favCurrencies = vars.favCurrencies
        return pb
          .collection('userSettings')
          .update<UserSettings>(vars.id, payload)
      }

      const existing = await pb
        .collection('userSettings')
        .getList<UserSettings>(1, 1)
      if (existing.items[0]) {
        const payload: Partial<Pick<UserSettings, 'colorMode' | 'favCurrencies'>> =
          {}
        if (vars.colorMode !== undefined) payload.colorMode = vars.colorMode
        if (vars.favCurrencies !== undefined)
          payload.favCurrencies = vars.favCurrencies
        return pb
          .collection('userSettings')
          .update<UserSettings>(existing.items[0].id, payload)
      }

      return pb.collection('userSettings').create<UserSettings>({
        userId,
        colorMode: vars.colorMode ?? 'system',
        favCurrencies: vars.favCurrencies ?? ['HKD', 'USD', 'JPY'],
      })
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.userSettings })
    },
  })
}
