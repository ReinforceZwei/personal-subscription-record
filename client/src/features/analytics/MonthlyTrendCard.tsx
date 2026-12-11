import { useMemo } from 'react'
import { BarChart } from '@mantine/charts'
import {
  Badge,
  Box,
  Card,
  Group,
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
import type { MonthTotals } from '@/lib/queries'

export interface MonthlyTrendCardProps {
  items: MonthTotals[]
  chartCurrency: string
  isLoading: boolean
}

/**
 * Monthly income vs. expense bar chart card for the selected currency.
 */
export function MonthlyTrendCard({
  items,
  chartCurrency,
  isLoading,
}: MonthlyTrendCardProps) {
  const monthlyChartData = useMemo(
    () =>
      items
        .filter((item) => item.currency === chartCurrency)
        .map((item) => ({
          month: item.month,
          收入: fromMinorUnits(item.income, chartCurrency),
          支出: fromMinorUnits(item.expense, chartCurrency),
        })),
    [items, chartCurrency],
  )

  return (
    <Card withBorder p="md" radius="md">
      <Stack gap="md">
        <Group justify="space-between" align="center">
          <Title order={4}>每月收支趨勢</Title>
          <Badge variant="light">{chartCurrency}</Badge>
        </Group>

        {isLoading ? (
          <Skeleton height={260} radius="md" />
        ) : monthlyChartData.length === 0 ? (
          <Box py="xl">
            <Text c="dimmed" ta="center" size="sm">
              尚無 {chartCurrency} 的月度資料
            </Text>
          </Box>
        ) : (
          <BarChart
            h={260}
            data={monthlyChartData}
            dataKey="month"
            series={[
              { name: '收入', color: 'teal.6' },
              { name: '支出', color: 'red.6' },
            ]}
            withLegend
            tickLine="y"
            valueFormatter={(value) =>
              formatCurrency(
                toMinorUnits(value, chartCurrency),
                chartCurrency,
              )
            }
          />
        )}
      </Stack>
    </Card>
  )
}
