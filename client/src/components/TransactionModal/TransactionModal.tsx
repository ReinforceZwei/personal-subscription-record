import { useMemo } from 'react'
import { Modal } from '@mantine/core'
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

export interface TransactionModalProps {
  opened: boolean
  onClose: () => void
  initialMode?: TransactionMode
  initialTemplate?: Template | null
  initialCategory?: Category | null
  editingTransaction?: Transaction | null
  reimbursementFor?: Transaction | null
}

/**
 * Modal wrapper for creating, editing, transferring, or reimbursing transactions.
 */
export function TransactionModal({
  opened,
  onClose,
  initialMode = 'expense',
  initialTemplate = null,
  initialCategory = null,
  editingTransaction = null,
  reimbursementFor = null,
}: TransactionModalProps) {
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

  const modalTitle = editingTransaction
    ? '編輯交易'
    : reimbursementFor
      ? '關聯還款'
      : initialTemplate
        ? `記帳：${initialTemplate.name}`
        : '新增記帳'

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={modalTitle}
      size={540}
      centered
      styles={{
        content: {
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        },
        header: {
          flexShrink: 0,
          borderBottom: '1px solid var(--mantine-color-default-border)',
        },
        body: {
          display: 'flex',
          flexDirection: 'column',
          flex: 1,
          minHeight: 0,
          overflow: 'hidden',
          padding: 0,
        },
      }}
    >
      {opened && (
        <TransactionForm
          key={`${initialMode}-${initialTemplate?.id ?? ''}-${initialCategory?.id ?? ''}-${editingTransaction?.id ?? ''}-${reimbursementFor?.id ?? ''}`}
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
      )}
    </Modal>
  )
}
