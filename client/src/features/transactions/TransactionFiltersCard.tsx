import {
  ActionIcon,
  Button,
  Card,
  Collapse,
  Group,
  SegmentedControl,
  Select,
  SimpleGrid,
  Stack,
  TextInput,
  Tooltip,
} from '@mantine/core'
import { DatePickerInput, type DatesRangeValue } from '@mantine/dates'
import { IconFilter, IconFilterOff, IconSearch, IconX } from '@tabler/icons-react'
import type {
  Account,
  Category,
  Payee,
  Tag,
  TransactionType,
} from '@/lib/pocketbase'

export interface TransactionFiltersCardProps {
  searchInput: string
  onSearchChange: (val: string) => void
  filtersOpen: boolean
  onToggleFilters: () => void
  hasActiveFilters: boolean
  onClearFilters: () => void
  typeFilter: TransactionType | ''
  onTypeFilterChange: (val: TransactionType | '') => void
  accountId: string
  onAccountIdChange: (val: string) => void
  categoryId: string
  onCategoryIdChange: (val: string) => void
  tagId: string
  onTagIdChange: (val: string) => void
  payeeId: string
  onPayeeIdChange: (val: string) => void
  dateRange: DatesRangeValue<string>
  onDateRangeChange: (val: DatesRangeValue<string>) => void
  accounts: Account[]
  categories: Category[]
  tags: Tag[]
  payees: Payee[]
}

/**
 * Search bar and collapsible multi-dimension filter card for transactions.
 */
export function TransactionFiltersCard({
  searchInput,
  onSearchChange,
  filtersOpen,
  onToggleFilters,
  hasActiveFilters,
  onClearFilters,
  typeFilter,
  onTypeFilterChange,
  accountId,
  onAccountIdChange,
  categoryId,
  onCategoryIdChange,
  tagId,
  onTagIdChange,
  payeeId,
  onPayeeIdChange,
  dateRange,
  onDateRangeChange,
  accounts,
  categories,
  tags,
  payees,
}: TransactionFiltersCardProps) {
  return (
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
                  onClick={() => onSearchChange('')}
                  aria-label="清除搜尋"
                >
                  <IconX size={14} />
                </ActionIcon>
              ) : null
            }
            value={searchInput}
            onChange={(e) => onSearchChange(e.currentTarget.value)}
            style={{ flex: 1 }}
          />
          <Button
            variant={filtersOpen ? 'light' : 'default'}
            leftSection={<IconFilter size={16} />}
            onClick={onToggleFilters}
          >
            篩選
          </Button>
          {hasActiveFilters && (
            <Tooltip label="清除所有篩選">
              <ActionIcon
                variant="light"
                color="gray"
                size={36}
                onClick={onClearFilters}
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
              onChange={(val) => onTypeFilterChange(val as TransactionType | '')}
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
                onChange={(v) => onAccountIdChange(v ?? '')}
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
                onChange={(v) => onCategoryIdChange(v ?? '')}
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
                onChange={(v) => onTagIdChange(v ?? '')}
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
                onChange={(v) => onPayeeIdChange(v ?? '')}
                searchable
                clearable
              />
              <DatePickerInput
                type="range"
                label="日期範圍"
                placeholder="選擇起訖日期"
                value={dateRange}
                onChange={onDateRangeChange}
                valueFormat="YYYY-MM-DD"
                clearable
              />
            </SimpleGrid>
          </Stack>
        </Collapse>
      </Stack>
    </Card>
  )
}
