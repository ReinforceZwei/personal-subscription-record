import {
  ActionIcon,
  Badge,
  Box,
  Card,
  Group,
  Pagination,
  Paper,
  Skeleton,
  Stack,
  Text,
  Tooltip,
} from '@mantine/core'
import {
  IconEdit,
  IconPaperclip,
  IconReceiptRefund,
  IconTrash,
} from '@tabler/icons-react'
import dayjs from 'dayjs'
import {
  formatCurrency,
  type Account,
  type Category,
  type Payee,
  type Tag,
  type Transaction,
} from '@/lib/pocketbase'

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

export interface TransactionListProps {
  groupedByDate: Array<{ dateKey: string; items: Transaction[] }>
  isLoading: boolean
  hasActiveFilters: boolean
  page: number
  totalItems: number
  totalPages: number
  onPageChange: (page: number) => void
  accountMap: Record<string, Account>
  categoryMap: Record<string, Category>
  tagMap: Record<string, Tag>
  payeeMap: Record<string, Payee>
  onPreviewAttachments: (tx: Transaction) => void
  onReimbursement: (tx: Transaction) => void
  onEdit: (tx: Transaction) => void
  onDelete: (tx: Transaction) => void
}

/**
 * Date-grouped transaction list with loading, empty, and pagination states.
 */
export function TransactionList({
  groupedByDate,
  isLoading,
  hasActiveFilters,
  page,
  totalItems,
  totalPages,
  onPageChange,
  accountMap,
  categoryMap,
  tagMap,
  payeeMap,
  onPreviewAttachments,
  onReimbursement,
  onEdit,
  onDelete,
}: TransactionListProps) {
  if (isLoading) {
    return (
      <Stack gap="sm">
        {Array.from({ length: 5 }).map((_, i) => (
          <Skeleton key={i} height={72} radius="md" />
        ))}
      </Stack>
    )
  }

  if (groupedByDate.length === 0) {
    return (
      <Paper withBorder p="xl" radius="md" ta="center">
        <Text c="dimmed" size="sm">
          {hasActiveFilters
            ? '沒有符合篩選條件的交易紀錄。'
            : '尚無交易紀錄，點擊右上角「新增記帳」開始記錄。'}
        </Text>
      </Paper>
    )
  }

  return (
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
                              onClick={() => onPreviewAttachments(tx)}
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
                              onClick={() => onReimbursement(tx)}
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
                            onClick={() => onEdit(tx)}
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
                            onClick={() => onDelete(tx)}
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
            共 {totalItems} 筆紀錄（第 {page} / {Math.max(1, totalPages)} 頁）
          </Text>
          {totalPages > 1 && (
            <Pagination
              total={totalPages}
              value={page}
              onChange={onPageChange}
              size="sm"
            />
          )}
        </Group>
      )}
    </Stack>
  )
}
