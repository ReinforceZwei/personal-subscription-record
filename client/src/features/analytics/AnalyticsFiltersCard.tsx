import {
  Box,
  Paper,
  SegmentedControl,
  Select,
  SimpleGrid,
  Stack,
} from '@mantine/core'
import { DatePickerInput } from '@mantine/dates'
import { IconCalendar } from '@tabler/icons-react'
import type { Account, Category, Payee, Tag } from '@/lib/pocketbase'
import { toDateStr, type DatePreset } from './datePresets'

export interface AnalyticsFiltersCardProps {
  preset: DatePreset
  onPresetChange: (preset: string) => void
  fromDate: string
  toDate: string
  onFromDateChange: (dateStr: string) => void
  onToDateChange: (dateStr: string) => void
  currency: string
  onCurrencyChange: (val: string) => void
  currencyOptions: Array<{ value: string; label: string }>
  accountId: string
  onAccountIdChange: (val: string) => void
  categoryId: string
  onCategoryIdChange: (val: string) => void
  payeeId: string
  onPayeeIdChange: (val: string) => void
  tagId: string
  onTagIdChange: (val: string) => void
  accounts: Account[]
  categories: Category[]
  payees: Payee[]
  tags: Tag[]
}

/**
 * Date range and dimension filters card for the analytics page.
 */
export function AnalyticsFiltersCard({
  preset,
  onPresetChange,
  fromDate,
  toDate,
  onFromDateChange,
  onToDateChange,
  currency,
  onCurrencyChange,
  currencyOptions,
  accountId,
  onAccountIdChange,
  categoryId,
  onCategoryIdChange,
  payeeId,
  onPayeeIdChange,
  tagId,
  onTagIdChange,
  accounts,
  categories,
  payees,
  tags,
}: AnalyticsFiltersCardProps) {
  return (
    <Paper withBorder p="md" radius="md">
      <Stack gap="sm">
        <Box style={{ overflowX: 'auto' }}>
          <SegmentedControl
            value={preset}
            onChange={onPresetChange}
            data={[
              { label: '本月', value: 'thisMonth' },
              { label: '上月', value: 'lastMonth' },
              { label: '近 3 個月', value: 'last3Months' },
              { label: '今年', value: 'thisYear' },
              { label: '全部', value: 'all' },
              ...(preset === 'custom'
                ? [{ label: '自訂', value: 'custom' }]
                : []),
            ]}
          />
        </Box>

        <SimpleGrid cols={{ base: 1, sm: 2, md: 3 }} spacing="sm">
          <DatePickerInput
            label="開始日期"
            placeholder="不限"
            valueFormat="YYYY-MM-DD"
            leftSection={<IconCalendar size={16} />}
            clearable
            value={fromDate || null}
            onChange={(val) => onFromDateChange(toDateStr(val))}
          />
          <DatePickerInput
            label="結束日期"
            placeholder="不限"
            valueFormat="YYYY-MM-DD"
            leftSection={<IconCalendar size={16} />}
            clearable
            value={toDate || null}
            onChange={(val) => onToDateChange(toDateStr(val))}
          />
          <Select
            label="幣別"
            placeholder="全部幣別"
            searchable
            clearable
            data={currencyOptions}
            value={currency || null}
            onChange={(val) => onCurrencyChange(val ?? '')}
          />
        </SimpleGrid>

        <SimpleGrid cols={{ base: 1, sm: 2, md: 4 }} spacing="sm">
          <Select
            label="帳戶"
            placeholder="全部帳戶"
            searchable
            clearable
            data={accounts.map((a) => ({
              value: a.id,
              label: `${a.name} (${a.currency})`,
            }))}
            value={accountId || null}
            onChange={(val) => onAccountIdChange(val ?? '')}
          />
          <Select
            label="分類"
            placeholder="全部分類"
            searchable
            clearable
            data={categories.map((c) => ({
              value: c.id,
              label: c.name,
            }))}
            value={categoryId || null}
            onChange={(val) => onCategoryIdChange(val ?? '')}
          />
          <Select
            label="收款人"
            placeholder="全部收款人"
            searchable
            clearable
            data={payees.map((p) => ({
              value: p.id,
              label: p.name,
            }))}
            value={payeeId || null}
            onChange={(val) => onPayeeIdChange(val ?? '')}
          />
          <Select
            label="標籤"
            placeholder="全部標籤"
            searchable
            clearable
            data={tags.map((t) => ({
              value: t.id,
              label: t.name,
            }))}
            value={tagId || null}
            onChange={(val) => onTagIdChange(val ?? '')}
          />
        </SimpleGrid>
      </Stack>
    </Paper>
  )
}
