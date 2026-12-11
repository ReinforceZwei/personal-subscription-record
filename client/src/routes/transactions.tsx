import { useMemo, useState } from 'react'
import { createFileRoute, redirect } from '@tanstack/react-router'
import {
  ActionIcon,
  Anchor,
  Badge,
  Box,
  Button,
  Card,
  Collapse,
  Container,
  Divider,
  Group,
  Image,
  Modal,
  Pagination,
  Paper,
  SegmentedControl,
  Select,
  SimpleGrid,
  Skeleton,
  Stack,
  Text,
  TextInput,
  Title,
  Tooltip,
} from '@mantine/core'
import { DatePickerInput, type DatesRangeValue } from '@mantine/dates'
import { useDebouncedValue } from '@mantine/hooks'
import { notifications } from '@mantine/notifications'
import {
  IconEdit,
  IconExternalLink,
  IconFileText,
  IconFilter,
  IconFilterOff,
  IconPaperclip,
  IconPlus,
  IconReceiptRefund,
  IconSearch,
  IconTrash,
  IconX,
} from '@tabler/icons-react'
import dayjs from 'dayjs'
import { TransactionModal } from '@/components/TransactionModal'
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

function isImageFile(filename: string): boolean {
  return /\.(jpe?g|png|webp|gif)$/i.test(filename)
}

function formatDateHeading(dateStr: string): string {
  const d = dayjs(dateStr)
  const today = dayjs().startOf('day')
  if (d.isSame(today, 'day')) return `今天 (${d.format('YYYY-MM-DD')})`
  if (d.isSame(today.subtract(1, 'day'), 'day')) {
    return `昨天 (${d.format('YYYY-MM-DD')})`
  }
  const weekdays = ['週日', '週一', '週二', '週三', '週四', '週五', '週六']
  return `${d.format('YYYY-MM-DD')} (${weekdays[d.day()]})`
}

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

        <Card withBorder padding="sm" radius="md">
          <Stack gap="sm">
            <Group gap="xs" wrap="nowrap">
              <TextInput
                placeholder="搜尋名稱或備註..."
                leftSection={<IconSearch size={16} />}
                rightSection={
                  searchInput ? (
                    <ActionIcon
                      size="xs"
                      variant="subtle"
                      color="gray"
                      onClick={() => {
                        setSearchInput('')
                        setPage(1)
                      }}
                      aria-label="清除搜尋"
                    >
                      <IconX size={14} />
                    </ActionIcon>
                  ) : null
                }
                value={searchInput}
                onChange={(e) => {
                  setSearchInput(e.currentTarget.value)
                  setPage(1)
                }}
                style={{ flex: 1 }}
              />
              <Button
                variant={filtersOpen ? 'light' : 'default'}
                leftSection={<IconFilter size={16} />}
                onClick={() => setFiltersOpen((o) => !o)}
              >
                篩選
              </Button>
              {hasActiveFilters && (
                <Tooltip label="清除所有篩選">
                  <ActionIcon
                    variant="light"
                    color="gray"
                    size={36}
                    onClick={clearFilters}
                    aria-label="清除所有篩選"
                  >
                    <IconFilterOff size={16} />
                  </ActionIcon>
                </Tooltip>
              )}
            </Group>

            <Collapse expanded={filtersOpen}>
              <Stack gap="xs" pt="xs">
                <SegmentedControl
                  value={typeFilter}
                  onChange={(val) => {
                    setTypeFilter(val as TransactionType | '')
                    setPage(1)
                  }}
                  data={[
                    { label: '全部類型', value: '' },
                    { label: '支出', value: 'expense' },
                    { label: '收入', value: 'income' },
                  ]}
                />
                <SimpleGrid cols={{ base: 1, sm: 2, md: 3 }} spacing="xs">
                  <Select
                    label="帳戶"
                    placeholder="全部帳戶"
                    data={accounts.map((a) => ({
                      value: a.id,
                      label: `${a.name} (${a.currency})`,
                    }))}
                    value={accountId || null}
                    onChange={(v) => {
                      setAccountId(v ?? '')
                      setPage(1)
                    }}
                    searchable
                    clearable
                  />
                  <Select
                    label="分類"
                    placeholder="全部分類"
                    data={categories.map((c) => ({
                      value: c.id,
                      label: c.name,
                    }))}
                    value={categoryId || null}
                    onChange={(v) => {
                      setCategoryId(v ?? '')
                      setPage(1)
                    }}
                    searchable
                    clearable
                  />
                  <Select
                    label="標籤"
                    placeholder="全部標籤"
                    data={tags.map((t) => ({
                      value: t.id,
                      label: t.name,
                    }))}
                    value={tagId || null}
                    onChange={(v) => {
                      setTagId(v ?? '')
                      setPage(1)
                    }}
                    searchable
                    clearable
                  />
                  <Select
                    label="交易對象"
                    placeholder="全部對象"
                    data={payees.map((p) => ({
                      value: p.id,
                      label: p.name,
                    }))}
                    value={payeeId || null}
                    onChange={(v) => {
                      setPayeeId(v ?? '')
                      setPage(1)
                    }}
                    searchable
                    clearable
                  />
                  <DatePickerInput
                    type="range"
                    label="日期範圍"
                    placeholder="選擇起訖日期"
                    value={dateRange}
                    onChange={(v) => {
                      setDateRange(v)
                      setPage(1)
                    }}
                    valueFormat="YYYY-MM-DD"
                    clearable
                  />
                </SimpleGrid>
              </Stack>
            </Collapse>
          </Stack>
        </Card>

        {isLoading ? (
          <Stack gap="sm">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} height={72} radius="md" />
            ))}
          </Stack>
        ) : groupedByDate.length === 0 ? (
          <Paper withBorder p="xl" radius="md" ta="center">
            <Text c="dimmed" size="sm">
              {hasActiveFilters
                ? '沒有符合篩選條件的交易紀錄。'
                : '尚無交易紀錄，點擊右上角「新增記帳」開始記錄。'}
            </Text>
          </Paper>
        ) : (
          <Stack gap="md">
            {groupedByDate.map(({ dateKey, items }) => (
              <Stack key={dateKey} gap="xs">
                <Group justify="space-between" align="center" px={4}>
                  <Text size="sm" fw={600} c="dimmed">
                    {formatDateHeading(dateKey)}
                  </Text>
                  <Text size="xs" c="dimmed">
                    {items.length} 筆
                  </Text>
                </Group>

                <Stack gap="xs">
                  {items.map((tx) => {
                    const cat = categoryMap[tx.categoryId]
                    const acc = accountMap[tx.accountId]
                    const payee = payeeMap[tx.payeeId]
                    const txTags = (tx.tagIds ?? [])
                      .map((id) => tagMap[id])
                      .filter(Boolean)
                    const isTransfer = Boolean(tx.transferGroupId)
                    const isReimbursement = Boolean(tx.transactionGroupId)
                    const isRecurring = Boolean(tx.recurringPlanId)

                    const displayName =
                      tx.name || cat?.name || (isTransfer ? '轉帳' : '未命名交易')

                    return (
                      <Card key={tx.id} withBorder padding="sm" radius="md">
                        <Group
                          justify="space-between"
                          align="flex-start"
                          wrap="nowrap"
                          gap="sm"
                        >
                          <Stack gap={4} style={{ minWidth: 0, flex: 1 }}>
                            <Group gap={6} wrap="wrap">
                              {cat?.color && (
                                <Box
                                  w={10}
                                  h={10}
                                  style={{
                                    borderRadius: '50%',
                                    backgroundColor: cat.color,
                                    flexShrink: 0,
                                  }}
                                />
                              )}
                              <Text fw={600} size="sm" truncate>
                                {displayName}
                              </Text>
                              {isTransfer && (
                                <Badge size="xs" variant="light" color="grape">
                                  轉帳
                                </Badge>
                              )}
                              {isReimbursement && (
                                <Badge size="xs" variant="light" color="teal">
                                  還款
                                </Badge>
                              )}
                              {isRecurring && (
                                <Badge size="xs" variant="light" color="indigo">
                                  週期
                                </Badge>
                              )}
                            </Group>

                            <Group gap={8} wrap="wrap">
                              <Text size="xs" c="dimmed">
                                {dayjs(tx.date).format('HH:mm')}
                              </Text>
                              {acc && (
                                <Text size="xs" c="dimmed">
                                  · {acc.name}
                                </Text>
                              )}
                              {cat && tx.name && (
                                <Text size="xs" c="dimmed">
                                  · {cat.name}
                                </Text>
                              )}
                              {payee && (
                                <Text size="xs" c="dimmed">
                                  · {payee.name}
                                </Text>
                              )}
                            </Group>

                            {tx.description && (
                              <Text size="xs" c="dimmed" lineClamp={2}>
                                {tx.description}
                              </Text>
                            )}

                            {txTags.length > 0 && (
                              <Group gap={4} wrap="wrap">
                                {txTags.map((tag) => (
                                  <Badge
                                    key={tag.id}
                                    size="xs"
                                    variant="dot"
                                    color={tag.color || 'gray'}
                                  >
                                    {tag.name}
                                  </Badge>
                                ))}
                              </Group>
                            )}
                          </Stack>

                          <Stack gap={6} align="flex-end" style={{ flexShrink: 0 }}>
                            <Stack gap={0} align="flex-end">
                              <Text
                                fw={700}
                                size="sm"
                                c={tx.type === 'income' ? 'teal' : undefined}
                              >
                                {tx.type === 'income' ? '+' : '-'}
                                {formatCurrency(tx.amount, tx.currency)}
                              </Text>
                              {tx.accountAmount > 0 && acc && (
                                <Text size="xs" c="dimmed">
                                  ({formatCurrency(tx.accountAmount, acc.currency)})
                                </Text>
                              )}
                            </Stack>

                            <Group gap={4}>
                              {tx.attachments && tx.attachments.length > 0 && (
                                <Tooltip
                                  label={`查看附件 (${tx.attachments.length})`}
                                >
                                  <ActionIcon
                                    size="sm"
                                    variant="subtle"
                                    color="gray"
                                    onClick={() => setPreviewTx(tx)}
                                    aria-label="查看附件"
                                  >
                                    <IconPaperclip size={15} />
                                  </ActionIcon>
                                </Tooltip>
                              )}
                              {tx.type === 'expense' && !isTransfer && (
                                <Tooltip label="關聯還款">
                                  <ActionIcon
                                    size="sm"
                                    variant="subtle"
                                    color="teal"
                                    onClick={() => openReimbursementModal(tx)}
                                    aria-label="關聯還款"
                                  >
                                    <IconReceiptRefund size={15} />
                                  </ActionIcon>
                                </Tooltip>
                              )}
                              <Tooltip label="編輯">
                                <ActionIcon
                                  size="sm"
                                  variant="subtle"
                                  color="blue"
                                  onClick={() => openEditModal(tx)}
                                  aria-label="編輯交易"
                                >
                                  <IconEdit size={15} />
                                </ActionIcon>
                              </Tooltip>
                              <Tooltip label="刪除">
                                <ActionIcon
                                  size="sm"
                                  variant="subtle"
                                  color="red"
                                  onClick={() => setDeletingTx(tx)}
                                  aria-label="刪除交易"
                                >
                                  <IconTrash size={15} />
                                </ActionIcon>
                              </Tooltip>
                            </Group>
                          </Stack>
                        </Group>
                      </Card>
                    )
                  })}
                </Stack>
              </Stack>
            ))}
            {totalItems > 0 && (
              <Group justify="space-between" align="center" wrap="wrap" pt="xs">
                <Text size="xs" c="dimmed">
                  共 {totalItems} 筆紀錄（第 {page} / {Math.max(1, totalPages)}{' '}
                  頁）
                </Text>
                {totalPages > 1 && (
                  <Pagination
                    total={totalPages}
                    value={page}
                    onChange={setPage}
                    size="sm"
                  />
                )}
              </Group>
            )}
          </Stack>
        )}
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

      <Modal
        opened={previewTx !== null}
        onClose={() => setPreviewTx(null)}
        title={`附件預覽${previewTx?.name ? `：${previewTx.name}` : ''}`}
        size="lg"
        centered
      >
        {previewTx && (
          <Stack gap="md">
            {(previewTx.attachments ?? []).map((filename, idx) => {
              const url = pb.files.getURL(previewTx, filename)
              return (
                <Stack key={filename} gap="xs">
                  {idx > 0 && <Divider />}
                  <Group justify="space-between" align="center">
                    <Text size="sm" fw={500} truncate>
                      {filename}
                    </Text>
                    <Anchor
                      href={url}
                      target="_blank"
                      rel="noopener noreferrer"
                      size="xs"
                    >
                      在新分頁開啟{' '}
                      <IconExternalLink
                        size={12}
                        style={{ verticalAlign: 'middle' }}
                      />
                    </Anchor>
                  </Group>
                  {isImageFile(filename) ? (
                    <Image
                      src={url}
                      alt={filename}
                      radius="md"
                      mah={420}
                      fit="contain"
                    />
                  ) : (
                    <Paper withBorder p="md" radius="md" ta="center">
                      <Stack align="center" gap="xs">
                        <IconFileText size={32} />
                        <Button
                          component="a"
                          href={url}
                          target="_blank"
                          rel="noopener noreferrer"
                          variant="light"
                          size="xs"
                          leftSection={<IconExternalLink size={14} />}
                        >
                          開啟 PDF / 檔案
                        </Button>
                      </Stack>
                    </Paper>
                  )}
                </Stack>
              )
            })}
          </Stack>
        )}
      </Modal>

      <Modal
        opened={deletingTx !== null}
        onClose={() => setDeletingTx(null)}
        title="確認刪除交易"
        size="sm"
        centered
      >
        <Stack gap="md">
          <Text size="sm">
            確定要刪除「
            {deletingTx?.name ||
              categoryMap[deletingTx?.categoryId ?? '']?.name ||
              '未命名交易'}
            」（
            {deletingTx
              ? formatCurrency(deletingTx.amount, deletingTx.currency)
              : ''}
            ）嗎？此操作無法復原。
          </Text>
          {deletingTx?.transferGroupId && (
            <Text size="xs" c="orange">
              注意：此筆為轉帳紀錄，僅會刪除單側交易，另一側轉帳紀錄需另行處理。
            </Text>
          )}
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setDeletingTx(null)}>
              取消
            </Button>
            <Button
              color="red"
              loading={deleteTransaction.isPending}
              onClick={handleConfirmDelete}
            >
              確定刪除
            </Button>
          </Group>
        </Stack>
      </Modal>
    </Container>
  )
}
