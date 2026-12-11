import {
  Badge,
  Card,
  Group,
  SimpleGrid,
  Skeleton,
  Stack,
  Text,
} from '@mantine/core'
import {
  IconArrowDownRight,
  IconArrowUpRight,
  IconScale,
} from '@tabler/icons-react'
import { formatCurrency } from '@/lib/pocketbase'
import type { CurrencyTotals } from '@/lib/queries'

export interface SummaryKpiCardsProps {
  byCurrency: CurrencyTotals[]
  isLoading: boolean
}

/**
 * Per-currency KPI summary cards (total expense, total income, net balance).
 */
export function SummaryKpiCards({
  byCurrency,
  isLoading,
}: SummaryKpiCardsProps) {
  if (isLoading) {
    return (
      <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="md">
        <Skeleton height={96} radius="md" />
        <Skeleton height={96} radius="md" />
        <Skeleton height={96} radius="md" />
      </SimpleGrid>
    )
  }

  if (byCurrency.length === 0) {
    return (
      <Card withBorder p="lg" radius="md">
        <Text c="dimmed" ta="center">
          此篩選條件下尚無交易紀錄
        </Text>
      </Card>
    )
  }

  return (
    <Stack gap="md">
      {byCurrency.map((curr) => (
        <Stack key={curr.currency} gap="xs">
          {byCurrency.length > 1 && (
            <Group gap="xs">
              <Badge variant="light" size="md">
                {curr.currency}
              </Badge>
              <Text size="xs" c="dimmed">
                共 {curr.count} 筆交易
              </Text>
            </Group>
          )}
          <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="md">
            <Card withBorder p="md" radius="md">
              <Group justify="space-between" mb={4}>
                <Text size="sm" c="dimmed">
                  總支出
                </Text>
                <IconArrowUpRight
                  size={18}
                  color="var(--mantine-color-red-6)"
                />
              </Group>
              <Text size="xl" fw={700} c="red.6">
                {formatCurrency(curr.expense, curr.currency)}
              </Text>
              {byCurrency.length === 1 && (
                <Text size="xs" c="dimmed" mt={4}>
                  共 {curr.count} 筆交易
                </Text>
              )}
            </Card>

            <Card withBorder p="md" radius="md">
              <Group justify="space-between" mb={4}>
                <Text size="sm" c="dimmed">
                  總收入
                </Text>
                <IconArrowDownRight
                  size={18}
                  color="var(--mantine-color-teal-6)"
                />
              </Group>
              <Text size="xl" fw={700} c="teal.6">
                {formatCurrency(curr.income, curr.currency)}
              </Text>
            </Card>

            <Card withBorder p="md" radius="md">
              <Group justify="space-between" mb={4}>
                <Text size="sm" c="dimmed">
                  淨收支
                </Text>
                <IconScale size={18} color="var(--mantine-color-blue-6)" />
              </Group>
              <Text
                size="xl"
                fw={700}
                c={curr.net >= 0 ? 'blue.6' : 'red.6'}
              >
                {curr.net >= 0 ? '+' : ''}
                {formatCurrency(curr.net, curr.currency)}
              </Text>
            </Card>
          </SimpleGrid>
        </Stack>
      ))}
    </Stack>
  )
}
