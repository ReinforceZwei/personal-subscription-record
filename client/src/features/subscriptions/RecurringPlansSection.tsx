import {
  ActionIcon,
  Badge,
  Box,
  Card,
  Group,
  Paper,
  Skeleton,
  Stack,
  Switch,
  Text,
  Title,
  Tooltip,
} from '@mantine/core'
import { IconEdit, IconRepeat, IconTrash } from '@tabler/icons-react'
import dayjs from 'dayjs'
import {
  formatCurrency,
  type Account,
  type Category,
  type RecurringPlan,
} from '@/lib/pocketbase'
import { formatRRuleLabel } from '@/lib/rrule'

export interface RecurringPlansSectionProps {
  plans: RecurringPlan[]
  isLoading: boolean
  accountMap: Record<string, Account>
  categoryMap: Record<string, Category>
  onToggleEnabled: (plan: RecurringPlan, enabled: boolean) => void
  onEdit: (plan: RecurringPlan) => void
  onDelete: (plan: RecurringPlan) => void
}

/**
 * Section listing all configured recurring plans with toggle, edit, and delete actions.
 */
export function RecurringPlansSection({
  plans,
  isLoading,
  accountMap,
  categoryMap,
  onToggleEnabled,
  onEdit,
  onDelete,
}: RecurringPlansSectionProps) {
  return (
    <Box>
      <Group gap="xs" mb="sm">
        <IconRepeat size={18} />
        <Title order={4}>所有週期計畫</Title>
      </Group>

      {isLoading ? (
        <Stack gap="xs">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} height={84} radius="md" />
          ))}
        </Stack>
      ) : plans.length === 0 ? (
        <Paper withBorder p="xl" radius="md" ta="center">
          <Text c="dimmed" size="sm">
            尚無週期計畫，點擊右上角「新增週期計畫」開始建立。
          </Text>
        </Paper>
      ) : (
        <Stack gap="xs">
          {plans.map((plan) => {
            const acc = accountMap[plan.accountId]
            const cat = categoryMap[plan.categoryId]
            return (
              <Card
                key={plan.id}
                withBorder
                padding="sm"
                radius="md"
                style={{ opacity: plan.enabled ? 1 : 0.65 }}
              >
                <Group
                  justify="space-between"
                  align="flex-start"
                  wrap="wrap"
                  gap="sm"
                >
                  <Stack gap={4} style={{ flex: 1, minWidth: 200 }}>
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
                      <Text fw={600} size="sm">
                        {plan.name}
                      </Text>
                      <Badge
                        size="xs"
                        variant="light"
                        color={plan.type === 'income' ? 'teal' : 'blue'}
                      >
                        {plan.type === 'income' ? '收入' : '支出'}
                      </Badge>
                      <Badge size="xs" variant="light" color="indigo">
                        {formatRRuleLabel(plan.rrule)}
                      </Badge>
                      <Badge
                        size="xs"
                        variant="outline"
                        color={plan.autoCreate ? 'teal' : 'orange'}
                      >
                        {plan.autoCreate
                          ? '自動入帳'
                          : `手動提醒 (提前 ${plan.remindBefore} 天)`}
                      </Badge>
                    </Group>

                    <Group gap={8} wrap="wrap">
                      <Text size="xs" c="dimmed">
                        下次到期：{dayjs(plan.nextDueDate).format('YYYY-MM-DD')}
                      </Text>
                      {acc && (
                        <Text size="xs" c="dimmed">
                          · {acc.name}
                        </Text>
                      )}
                      {cat && (
                        <Text size="xs" c="dimmed">
                          · {cat.name}
                        </Text>
                      )}
                    </Group>

                    {plan.description && (
                      <Text size="xs" c="dimmed" lineClamp={1}>
                        {plan.description}
                      </Text>
                    )}
                  </Stack>

                  <Group gap="sm" align="center">
                    <Text
                      fw={700}
                      size="sm"
                      c={plan.type === 'income' ? 'teal' : undefined}
                    >
                      {plan.type === 'income' ? '+' : '-'}
                      {formatCurrency(plan.amount, plan.currency)}
                    </Text>

                    <Switch
                      size="sm"
                      checked={plan.enabled}
                      onChange={(e) =>
                        onToggleEnabled(plan, e.currentTarget.checked)
                      }
                      aria-label={`切換 ${plan.name} 啟用狀態`}
                    />

                    <Group gap={4}>
                      <Tooltip label="編輯">
                        <ActionIcon
                          size="sm"
                          variant="subtle"
                          color="blue"
                          onClick={() => onEdit(plan)}
                          aria-label="編輯週期計畫"
                        >
                          <IconEdit size={15} />
                        </ActionIcon>
                      </Tooltip>
                      <Tooltip label="刪除">
                        <ActionIcon
                          size="sm"
                          variant="subtle"
                          color="red"
                          onClick={() => onDelete(plan)}
                          aria-label="刪除週期計畫"
                        >
                          <IconTrash size={15} />
                        </ActionIcon>
                      </Tooltip>
                    </Group>
                  </Group>
                </Group>
              </Card>
            )
          })}
        </Stack>
      )}
    </Box>
  )
}
