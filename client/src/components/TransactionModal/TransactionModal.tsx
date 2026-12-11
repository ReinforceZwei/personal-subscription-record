/* eslint-disable react-refresh/only-export-components */
import { useMemo } from 'react'
import { modals } from '@mantine/modals'
import { MODAL_FORM_STYLES } from '@/components/modalStyles'
import type { Category, Template, Transaction } from '@/lib/pocketbase'
import {
  useAccounts,
  useCategories,
  usePayees,
  useTags,
  useUserSettings,
} from '@/lib/queries'
import type { TransactionMode } from '@/lib/transaction'
import { TransactionForm } from './TransactionForm'

export interface TransactionModalOptions {
  initialMode?: TransactionMode
  initialTemplate?: Template | null
  initialCategory?: Category | null
  editingTransaction?: Transaction | null
  reimbursementFor?: Transaction | null
}

function TransactionModalContent({
  onClose,
  initialMode = 'expense',
  initialTemplate = null,
  initialCategory = null,
  editingTransaction = null,
  reimbursementFor = null,
}: TransactionModalOptions & { onClose: () => void }) {
  const { data: accounts = [] } = useAccounts()
  const { data: categories = [] } = useCategories()
  const { data: tags = [] } = useTags()
  const { data: payees = [] } = usePayees()
  const { data: userSettings } = useUserSettings()

  const enabledAccounts = useMemo(
    () => accounts.filter((a) => a.enabled),
    [accounts],
  )
  const enabledCategories = useMemo(
    () => categories.filter((c) => c.enabled),
    [categories],
  )
  const enabledTags = useMemo(() => tags.filter((t) => t.enabled), [tags])
  const enabledPayees = useMemo(
    () => payees.filter((p) => p.enabled),
    [payees],
  )
  const favCurrencies = useMemo(
    () => userSettings?.favCurrencies ?? [],
    [userSettings?.favCurrencies],
  )

  return (
    <TransactionForm
      onClose={onClose}
      initialMode={initialMode}
      initialTemplate={initialTemplate}
      initialCategory={initialCategory}
      editingTransaction={editingTransaction}
      reimbursementFor={reimbursementFor}
      enabledAccounts={enabledAccounts}
      enabledCategories={enabledCategories}
      enabledTags={enabledTags}
      enabledPayees={enabledPayees}
      allAccounts={accounts}
      favCurrencies={favCurrencies}
    />
  )
}

/**
 * Opens the transaction modal for creating, editing, transferring, or reimbursing.
 */
export function openTransactionModal(options: TransactionModalOptions = {}) {
  const {
    editingTransaction = null,
    reimbursementFor = null,
    initialTemplate = null,
  } = options

  const title = editingTransaction
    ? '編輯交易'
    : reimbursementFor
      ? '關聯還款'
      : initialTemplate
        ? `記帳：${initialTemplate.name}`
        : '新增記帳'

  const id = modals.open({
    title,
    size: 540,
    centered: true,
    styles: MODAL_FORM_STYLES,
    children: (
      <TransactionModalContent
        onClose={() => modals.close(id)}
        {...options}
      />
    ),
  })
}
