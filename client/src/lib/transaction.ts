import {
  fromMinorUnits,
  toMinorUnits,
  type Category,
  type Template,
  type TransactionType,
} from './pocketbase'

export type TransactionMode = TransactionType | 'transfer'

export interface SingleTransactionInput {
  userId: string
  type: TransactionType
  amountMajor: number
  currency: string
  accountId: string
  accountCurrency: string
  accountAmountMajor?: number
  date: string
  categoryId?: string
  payeeId?: string
  name?: string
  description?: string
  tagIds?: string[]
  recurringPlanId?: string
}

export interface TransactionWritePayload {
  userId: string
  type: TransactionType
  amount: number
  currency: string
  accountId: string
  accountAmount: number
  date: string
  categoryId: string
  payeeId: string
  transferGroupId: string
  transactionGroupId: string
  name: string
  description: string
  recurringPlanId: string
  tagIds: string[]
}

export interface TransferTransactionInput {
  userId: string
  fromAccountId: string
  fromAccountCurrency: string
  toAccountId: string
  toAccountCurrency: string
  amountMajor: number
  currency: string
  fromAccountAmountMajor?: number
  toAccountAmountMajor?: number
  date: string
  categoryId?: string
  payeeId?: string
  name?: string
  description?: string
  tagIds?: string[]
  transferGroupId?: string
}

export function needsAccountAmount(
  transactionCurrency: string,
  accountCurrency?: string,
): boolean {
  if (!accountCurrency) return false
  return (
    transactionCurrency.trim().toUpperCase() !==
    accountCurrency.trim().toUpperCase()
  )
}

export function buildSingleTransactionPayload(
  input: SingleTransactionInput,
): TransactionWritePayload {
  const currency = input.currency.trim().toUpperCase()
  const accountCurrency = input.accountCurrency.trim().toUpperCase()
  const amount = toMinorUnits(input.amountMajor, currency)
  const crossCurrency = needsAccountAmount(currency, accountCurrency)
  const accountAmount = crossCurrency
    ? toMinorUnits(input.accountAmountMajor ?? 0, accountCurrency)
    : 0

  return {
    userId: input.userId,
    type: input.type,
    amount,
    currency,
    accountId: input.accountId,
    accountAmount,
    date: input.date,
    categoryId: input.categoryId ?? '',
    payeeId: input.payeeId ?? '',
    transferGroupId: '',
    transactionGroupId: '',
    name: input.name?.trim() ?? '',
    description: input.description?.trim() ?? '',
    recurringPlanId: input.recurringPlanId ?? '',
    tagIds: input.tagIds ?? [],
  }
}

export function buildTransferPayloads(
  input: TransferTransactionInput,
): [TransactionWritePayload, TransactionWritePayload] {
  const transferGroupId = input.transferGroupId || crypto.randomUUID()
  const currency = input.currency.trim().toUpperCase()
  const fromCurrency = input.fromAccountCurrency.trim().toUpperCase()
  const toCurrency = input.toAccountCurrency.trim().toUpperCase()
  const amount = toMinorUnits(input.amountMajor, currency)

  const fromAccountAmount = needsAccountAmount(currency, fromCurrency)
    ? toMinorUnits(input.fromAccountAmountMajor ?? 0, fromCurrency)
    : 0

  const toAccountAmount = needsAccountAmount(currency, toCurrency)
    ? toMinorUnits(input.toAccountAmountMajor ?? 0, toCurrency)
    : 0

  const base = {
    userId: input.userId,
    amount,
    currency,
    date: input.date,
    categoryId: input.categoryId ?? '',
    payeeId: input.payeeId ?? '',
    transferGroupId,
    transactionGroupId: '',
    name: input.name?.trim() ?? '',
    description: input.description?.trim() ?? '',
    recurringPlanId: '',
    tagIds: input.tagIds ?? [],
  }

  const expenseLeg: TransactionWritePayload = {
    ...base,
    type: 'expense',
    accountId: input.fromAccountId,
    accountAmount: fromAccountAmount,
  }

  const incomeLeg: TransactionWritePayload = {
    ...base,
    type: 'income',
    accountId: input.toAccountId,
    accountAmount: toAccountAmount,
  }

  return [expenseLeg, incomeLeg]
}

export interface TransactionFormDefaults {
  mode: TransactionMode
  amountMajor: number | ''
  currency: string
  accountId: string
  toAccountId: string
  accountAmountMajor: number | ''
  toAccountAmountMajor: number | ''
  categoryId: string
  payeeId: string
  tagIds: string[]
  name: string
  description: string
}

export function toTransactionFormDefaults(options: {
  mode?: TransactionMode
  template?: Template | null
  category?: Category | null
  defaultCurrency?: string
  defaultAccountId?: string
}): TransactionFormDefaults {
  const {
    mode = 'expense',
    template,
    category,
    defaultCurrency = 'HKD',
    defaultAccountId = '',
  } = options

  if (template) {
    const currency = template.currency || defaultCurrency
    return {
      mode: template.type,
      amountMajor:
        template.amount > 0 ? fromMinorUnits(template.amount, currency) : '',
      currency,
      accountId: template.accountId || defaultAccountId,
      toAccountId: '',
      accountAmountMajor: '',
      toAccountAmountMajor: '',
      categoryId: template.categoryId || '',
      payeeId: template.payeeId || '',
      tagIds: template.tagIds ?? [],
      name: template.transactionName || template.name || '',
      description: template.transactionDescription || '',
    }
  }

  if (category) {
    return {
      mode,
      amountMajor: '',
      currency: defaultCurrency,
      accountId: defaultAccountId,
      toAccountId: '',
      accountAmountMajor: '',
      toAccountAmountMajor: '',
      categoryId: category.id,
      payeeId: '',
      tagIds: [],
      name: '',
      description: '',
    }
  }

  return {
    mode,
    amountMajor: '',
    currency: defaultCurrency,
    accountId: defaultAccountId,
    toAccountId: '',
    accountAmountMajor: '',
    toAccountAmountMajor: '',
    categoryId: '',
    payeeId: '',
    tagIds: [],
    name: '',
    description: '',
  }
}

export function buildRecordFormData(
  payload: TransactionWritePayload,
  attachments: File[] = [],
): FormData | TransactionWritePayload {
  if (attachments.length === 0) {
    return payload
  }
  const fd = new FormData()
  for (const [key, value] of Object.entries(payload)) {
    if (Array.isArray(value)) {
      for (const item of value) {
        fd.append(key, item)
      }
    } else {
      fd.append(key, String(value))
    }
  }
  for (const file of attachments) {
    fd.append('attachments', file)
  }
  return fd
}
