import { Link } from '@tanstack/react-router'
import {
  Badge,
  Box,
  Button,
  Card,
  ColorSwatch,
  Group,
  Progress,
  SimpleGrid,
  Skeleton,
  Stack,
  Text,
  Title,
} from '@mantine/core'
import { BUDGET_PERIOD_LABELS } from '@/lib/constants'
import { formatCurrency } from '@/lib/pocketbase'
import type { BudgetProgressItem } from '@/lib/queries'

export interface BudgetProgressSectionProps {
  items: BudgetProgressItem[]
  isLoading: boolean
}

/**
 * Budget progress overview cards with links to budget management.
 */
export function BudgetProgressSection({
  items,
  isLoading,
}: BudgetProgressSectionProps) {
  return (
    <Stack gap="sm">
      <Group justify="space-between" align="center">
        <Title order={3}>預算進度</Title>
        <Button component={Link} to="/manage" variant="subtle" size="xs">
          管理預算
        </Button>
      </Group>

      {isLoading ? (
        <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="md">
          <Skeleton height={120} radius="md" />
          <Skeleton height={120} radius="md" />
        </SimpleGrid>
      ) : items.length === 0 ? (
        <Card withBorder p="lg" radius="md">
          <Group justify="space-between" align="center">
            <Text c="dimmed" size="sm">
              尚未設定任何啟用的預算
            </Text>
            <Button component={Link} to="/manage" variant="light" size="xs">
              前往設定
            </Button>
          </Group>
        </Card>
      ) : (
        <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="md">
          {items.map((item) => {
            const isOver = item.percent > 100
            const isNear = item.percent >= 80 && item.percent <= 100
            const progressColor = isOver
              ? 'red'
              : isNear
                ? 'orange'
                : item.color || 'blue'

            return (
              <Card key={item.budgetId} withBorder p="md" radius="md">
                <Stack gap="xs">
                  <Group justify="space-between" align="flex-start">
                    <Box>
                      <Group gap="xs">
                        {item.color && (
                          <ColorSwatch
                            color={item.color}
                            size={12}
                            withShadow={false}
                          />
                        )}
                        <Text fw={600}>{item.name}</Text>
                        <Badge size="xs" variant="light">
                          {BUDGET_PERIOD_LABELS[item.period] ?? item.period}
                        </Badge>
                      </Group>
                      <Text size="xs" c="dimmed" mt={2}>
                        {item.windowStart} ~ {item.windowEnd} ·{' '}
                        {item.transactionCount} 筆支出
                      </Text>
                    </Box>
                    <Badge
                      color={progressColor}
                      variant={isOver ? 'filled' : 'light'}
                    >
                      {item.percent.toFixed(1)}%
                    </Badge>
                  </Group>

                  <Progress
                    value={Math.min(item.percent, 100)}
                    color={progressColor}
                    size="lg"
                    radius="xl"
                  />

                  <Group justify="space-between" fz="sm">
                    <Text size="sm">
                      已用{' '}
                      <Text span fw={600}>
                        {formatCurrency(item.spent, item.currency)}
                      </Text>{' '}
                      / {formatCurrency(item.amount, item.currency)}
                    </Text>
                    <Text
                      size="sm"
                      fw={600}
                      c={item.remaining < 0 ? 'red.6' : 'dimmed'}
                    >
                      {item.remaining < 0
                        ? `超支 ${formatCurrency(Math.abs(item.remaining), item.currency)}`
                        : `剩餘 ${formatCurrency(item.remaining, item.currency)}`}
                    </Text>
                  </Group>
                </Stack>
              </Card>
            )
          })}
        </SimpleGrid>
      )}
    </Stack>
  )
}
