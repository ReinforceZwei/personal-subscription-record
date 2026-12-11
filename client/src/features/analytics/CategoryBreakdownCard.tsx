import { useMemo } from 'react'
import { DonutChart } from '@mantine/charts'
import {
  Badge,
  Box,
  Card,
  ColorSwatch,
  Divider,
  Group,
  SegmentedControl,
  Skeleton,
  Stack,
  Text,
  Title,
} from '@mantine/core'
import {
  formatCurrency,
  fromMinorUnits,
  toMinorUnits,
} from '@/lib/pocketbase'
import type { CategoryTotals } from '@/lib/queries'

const FALLBACK_COLORS = [
  '#228be6',
  '#12b886',
  '#fd7e14',
  '#be4bdb',
  '#15aabf',
  '#e64980',
  '#82c91e',
  '#4c6ef5',
  '#fab005',
]

export interface CategoryBreakdownCardProps {
  items: CategoryTotals[]
  chartCurrency: string
  categoryMetric: 'expense' | 'income'
  onMetricChange: (metric: 'expense' | 'income') => void
  isLoading: boolean
}

/**
 * Category share donut chart and ranked breakdown list.
 */
export function CategoryBreakdownCard({
  items,
  chartCurrency,
  categoryMetric,
  onMetricChange,
  isLoading,
}: CategoryBreakdownCardProps) {
  const categoryBreakdown = useMemo(() => {
    const filtered = items
      .filter((item) => item.currency === chartCurrency)
      .map((item, idx) => {
        const valueMinor =
          categoryMetric === 'expense' ? item.expense : item.income
        return {
          ...item,
          valueMinor,
          colorHex:
            item.color && item.color.trim() !== ''
              ? item.color
              : FALLBACK_COLORS[idx % FALLBACK_COLORS.length],
        }
      })
      .filter((item) => item.valueMinor > 0)
      .sort((a, b) => b.valueMinor - a.valueMinor)

    const totalMinor = filtered.reduce((sum, item) => sum + item.valueMinor, 0)
    return { items: filtered, totalMinor }
  }, [items, chartCurrency, categoryMetric])

  const donutData = useMemo(
    () =>
      categoryBreakdown.items.map((item) => ({
        name: item.categoryName || '未分類',
        value: fromMinorUnits(item.valueMinor, chartCurrency),
        color: item.colorHex,
      })),
    [categoryBreakdown.items, chartCurrency],
  )

  return (
    <Card withBorder p="md" radius="md">
      <Stack gap="md">
        <Group justify="space-between" align="center">
          <Title order={4}>分類佔比</Title>
          <Group gap="xs">
            <SegmentedControl
              size="xs"
              value={categoryMetric}
              onChange={(val) => onMetricChange(val as 'expense' | 'income')}
              data={[
                { label: '支出', value: 'expense' },
                { label: '收入', value: 'income' },
              ]}
            />
            <Badge variant="light">{chartCurrency}</Badge>
          </Group>
        </Group>

        {isLoading ? (
          <Skeleton height={260} radius="md" />
        ) : donutData.length === 0 ? (
          <Box py="xl">
            <Text c="dimmed" ta="center" size="sm">
              尚無 {chartCurrency} 的分類
              {categoryMetric === 'expense' ? '支出' : '收入'}資料
            </Text>
          </Box>
        ) : (
          <Stack gap="md">
            <Group justify="center">
              <DonutChart
                size={180}
                thickness={26}
                data={donutData}
                tooltipDataSource="segment"
                valueFormatter={(value) =>
                  formatCurrency(
                    toMinorUnits(value, chartCurrency),
                    chartCurrency,
                  )
                }
              />
            </Group>

            <Divider />

            <Stack gap="xs">
              {categoryBreakdown.items.map((item) => {
                const pct =
                  categoryBreakdown.totalMinor > 0
                    ? (item.valueMinor / categoryBreakdown.totalMinor) * 100
                    : 0
                return (
                  <Group
                    key={`${item.categoryId || 'uncategorized'}-${item.currency}`}
                    justify="space-between"
                    wrap="nowrap"
                  >
                    <Group gap="xs" wrap="nowrap" style={{ minWidth: 0 }}>
                      <ColorSwatch
                        color={item.colorHex}
                        size={12}
                        withShadow={false}
                      />
                      <Text size="sm" truncate>
                        {item.categoryName || '未分類'}
                      </Text>
                      <Text size="xs" c="dimmed">
                        ({item.count})
                      </Text>
                    </Group>
                    <Group gap="sm" wrap="nowrap">
                      <Text size="xs" c="dimmed">
                        {pct.toFixed(1)}%
                      </Text>
                      <Text size="sm" fw={600}>
                        {formatCurrency(item.valueMinor, chartCurrency)}
                      </Text>
                    </Group>
                  </Group>
                )
              })}
            </Stack>
          </Stack>
        )}
      </Stack>
    </Card>
  )
}
