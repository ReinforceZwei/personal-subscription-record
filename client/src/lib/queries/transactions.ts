import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { pb, type Transaction, type TransactionType } from '../pocketbase'
import {
  buildRecordFormData,
  buildSingleTransactionPayload,
  buildTransferPayloads,
  type SingleTransactionInput,
  type TransferTransactionInput,
} from '../transaction'
import { getCurrentUserId, queryKeys } from './keys'

export const TRANSACTIONS_PAGE_SIZE = 30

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
    mutationFn: async (
      vars: CreateTransactionVars,
    ): Promise<Transaction[]> => {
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

export function useTransactions(
  filters: TransactionFilters = {},
  page = 1,
  perPage = TRANSACTIONS_PAGE_SIZE,
) {
  const filter = buildTransactionsFilter(filters)
  return useQuery({
    queryKey: [...queryKeys.transactions, filters, page, perPage],
    queryFn: () =>
      pb.collection('transactions').getList<Transaction>(page, perPage, {
        sort: '-date,-created',
        ...(filter ? { filter } : {}),
      }),
    placeholderData: keepPreviousData,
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
      input: Omit<
        SingleTransactionInput,
        'userId' | 'type' | 'transactionGroupId'
      >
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
