import { useMemo, useState } from 'react'
import { createFileRoute, redirect } from '@tanstack/react-router'
import { Button, Container, Group, Stack, Title } from '@mantine/core'
import { type DatesRangeValue } from '@mantine/dates'
import { useDebouncedValue } from '@mantine/hooks'
import { notifications } from '@mantine/notifications'
import { IconPlus } from '@tabler/icons-react'
import dayjs from 'dayjs'
import { ConfirmDeleteModal } from '@/components/ConfirmDeleteModal'
import { TransactionModal } from '@/components/TransactionModal'
import { AttachmentPreviewModal } from '@/features/transactions/AttachmentPreviewModal'
import { TransactionFiltersCard } from '@/features/transactions/TransactionFiltersCard'
import { TransactionList } from '@/features/transactions/TransactionList'
import {
  formatCurrency,
  pb,
  type Transaction,
  type TransactionType,
} from '@/lib/pocketbase'
import {
  useAccounts,
  useCategories,
  useDeleteTransaction,
  usePayees,
  useTags,
  useTransactions,
  type TransactionFilters,
} from '@/lib/queries'

export const Route = createFileRoute('/transactions')({
  beforeLoad: () => {
    if (!pb.authStore.isValid) {
      throw redirect({ to: '/login' })
    }
  },
  component: TransactionsPage,
})

function TransactionsPage() {
  const { data: accounts = [] } = useAccounts()
  const { data: categories = [] } = useCategories()
  const { data: tags = [] } = useTags()
  const { data: payees = [] } = usePayees()
  const deleteTransaction = useDeleteTransaction()

  const [searchInput, setSearchInput] = useState('')
  const [debouncedSearch] = useDebouncedValue(searchInput, 250)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [page, setPage] = useState(1)

  const [typeFilter, setTypeFilter] = useState<TransactionType | ''>('')
  const [accountId, setAccountId] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [tagId, setTagId] = useState('')
  const [payeeId, setPayeeId] = useState('')
  const [dateRange, setDateRange] = useState<DatesRangeValue<string>>([
    null,
    null,
  ])

  const queryFilters: TransactionFilters = useMemo(
    () => ({
      search: debouncedSearch.trim() || undefined,
      type: typeFilter,
      accountId,
      categoryId,
      tagId,
      payeeId,
      dateFrom: dateRange[0]
        ? dayjs(dateRange[0]).format('YYYY-MM-DD')
        : undefined,
      dateTo: dateRange[1]
        ? dayjs(dateRange[1]).format('YYYY-MM-DD')
        : undefined,
    }),
    [
      debouncedSearch,
      typeFilter,
      accountId,
      categoryId,
      tagId,
      payeeId,
      dateRange,
    ],
  )

  const { data, isLoading } = useTransactions(queryFilters, page)
  const totalItems = data?.totalItems ?? 0
  const totalPages = data?.totalPages ?? 1

  const accountMap = useMemo(
    () => Object.fromEntries(accounts.map((a) => [a.id, a])),
    [accounts],
  )
  const categoryMap = useMemo(
    () => Object.fromEntries(categories.map((c) => [c.id, c])),
    [categories],
  )
  const tagMap = useMemo(
    () => Object.fromEntries(tags.map((t) => [t.id, t])),
    [tags],
  )
  const payeeMap = useMemo(
    () => Object.fromEntries(payees.map((p) => [p.id, p])),
    [payees],
  )

  const groupedByDate = useMemo(() => {
    const items = data?.items ?? []
    const groups: Array<{ dateKey: string; items: Transaction[] }> = []
    const byKey = new Map<string, Transaction[]>()

    for (const tx of items) {
      const key = dayjs(tx.date).format('YYYY-MM-DD')
      const existing = byKey.get(key)
      if (existing) {
        existing.push(tx)
      } else {
        const list = [tx]
        byKey.set(key, list)
        groups.push({ dateKey: key, items: list })
      }
    }
    return groups
  }, [data?.items])

  const hasActiveFilters = Boolean(
    searchInput.trim() ||
      typeFilter ||
      accountId ||
      categoryId ||
      tagId ||
      payeeId ||
      dateRange[0] ||
      dateRange[1],
  )

  const clearFilters = () => {
    setSearchInput('')
    setTypeFilter('')
    setAccountId('')
    setCategoryId('')
    setTagId('')
    setPayeeId('')
    setDateRange([null, null])
    setPage(1)
  }

  const [txModalOpen, setTxModalOpen] = useState(false)
  const [editingTx, setEditingTx] = useState<Transaction | null>(null)
  const [reimbursementTx, setReimbursementTx] = useState<Transaction | null>(
    null,
  )
  const [previewTx, setPreviewTx] = useState<Transaction | null>(null)
  const [deletingTx, setDeletingTx] = useState<Transaction | null>(null)

  const openCreateModal = () => {
    setEditingTx(null)
    setReimbursementTx(null)
    setTxModalOpen(true)
  }

  const openEditModal = (tx: Transaction) => {
    setReimbursementTx(null)
    setEditingTx(tx)
    setTxModalOpen(true)
  }

  const openReimbursementModal = (tx: Transaction) => {
    setEditingTx(null)
    setReimbursementTx(tx)
    setTxModalOpen(true)
  }

  const handleConfirmDelete = async () => {
    if (!deletingTx) return
    try {
      await deleteTransaction.mutateAsync(deletingTx.id)
      notifications.show({
        title: '已刪除',
        message: '已刪除交易紀錄',
        color: 'teal',
      })
      setDeletingTx(null)
    } catch {
      notifications.show({
        title: '刪除失敗',
        message: '無法刪除此交易紀錄，請稍後再試。',
        color: 'red',
      })
    }
  }

  const deleteTargetName =
    deletingTx?.name ||
    categoryMap[deletingTx?.categoryId ?? '']?.name ||
    '未命名交易'
  const deleteTargetAmount = deletingTx
    ? formatCurrency(deletingTx.amount, deletingTx.currency)
    : ''

  return (
    <Container size="md" py="md">
      <Stack gap="md">
        <Group justify="space-between" align="center" wrap="wrap">
          <Title order={2}>明細</Title>
          <Button
            leftSection={<IconPlus size={16} />}
            onClick={openCreateModal}
          >
            新增記帳
          </Button>
        </Group>

        <TransactionFiltersCard
          searchInput={searchInput}
          onSearchChange={(val) => {
            setSearchInput(val)
            setPage(1)
          }}
          filtersOpen={filtersOpen}
          onToggleFilters={() => setFiltersOpen((o) => !o)}
          hasActiveFilters={hasActiveFilters}
          onClearFilters={clearFilters}
          typeFilter={typeFilter}
          onTypeFilterChange={(val) => {
            setTypeFilter(val)
            setPage(1)
          }}
          accountId={accountId}
          onAccountIdChange={(val) => {
            setAccountId(val)
            setPage(1)
          }}
          categoryId={categoryId}
          onCategoryIdChange={(val) => {
            setCategoryId(val)
            setPage(1)
          }}
          tagId={tagId}
          onTagIdChange={(val) => {
            setTagId(val)
            setPage(1)
          }}
          payeeId={payeeId}
          onPayeeIdChange={(val) => {
            setPayeeId(val)
            setPage(1)
          }}
          dateRange={dateRange}
          onDateRangeChange={(val) => {
            setDateRange(val)
            setPage(1)
          }}
          accounts={accounts}
          categories={categories}
          tags={tags}
          payees={payees}
        />

        <TransactionList
          groupedByDate={groupedByDate}
          isLoading={isLoading}
          hasActiveFilters={hasActiveFilters}
          page={page}
          totalItems={totalItems}
          totalPages={totalPages}
          onPageChange={setPage}
          accountMap={accountMap}
          categoryMap={categoryMap}
          tagMap={tagMap}
          payeeMap={payeeMap}
          onPreviewAttachments={setPreviewTx}
          onReimbursement={openReimbursementModal}
          onEdit={openEditModal}
          onDelete={setDeletingTx}
        />
      </Stack>

      <TransactionModal
        opened={txModalOpen}
        onClose={() => {
          setTxModalOpen(false)
          setEditingTx(null)
          setReimbursementTx(null)
        }}
        editingTransaction={editingTx}
        reimbursementFor={reimbursementTx}
      />

      <AttachmentPreviewModal
        transaction={previewTx}
        onClose={() => setPreviewTx(null)}
      />

      <ConfirmDeleteModal
        opened={deletingTx !== null}
        title="確認刪除交易"
        message={`確定要刪除「${deleteTargetName}」（${deleteTargetAmount}）嗎？此操作無法復原。`}
        warning={
          deletingTx?.transferGroupId
            ? '注意：此筆為轉帳紀錄，僅會刪除單側交易，另一側轉帳紀錄需另行處理。'
            : undefined
        }
        loading={deleteTransaction.isPending}
        onClose={() => setDeletingTx(null)}
        onConfirm={handleConfirmDelete}
      />
    </Container>
  )
}
