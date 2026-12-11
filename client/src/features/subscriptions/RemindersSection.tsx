import {
  Alert,
  Badge,
  Box,
  Button,
  Group,
  Skeleton,
  Stack,
  Text,
  Title,
} from '@mantine/core'
import { IconBellRinging, IconCheck } from '@tabler/icons-react'
import dayjs from 'dayjs'
import {
  formatCurrency,
  type Account,
  type Category,
  type RecurringPlan,
} from '@/lib/pocketbase'
import { formatRRuleLabel } from '@/lib/rrule'

export interface RemindersSectionProps {
  reminders: RecurringPlan[]
  isLoading: boolean
  accountMap: Record<string, Account>
  categoryMap: Record<string, Category>
  onConfirm: (plan: RecurringPlan) => void
}

/**
 * Section displaying pending recurring reminders awaiting manual confirmation.
 */
export function RemindersSection({
  reminders,
  isLoading,
  accountMap,
  categoryMap,
  onConfirm,
}: RemindersSectionProps) {
  return (
    <Box>
      <Group gap="xs" mb="xs">
        <IconBellRinging size={18} />
        <Title order={4}>待確認提醒</Title>
        {reminders.length > 0 && (
          <Badge size="sm" color="orange" variant="filled">
            {reminders.length}
          </Badge>
        )}
      </Group>

      {isLoading ? (
        <Skeleton height={72} radius="md" />
      ) : reminders.length === 0 ? (
        <Alert variant="light" color="gray">
          目前沒有待確認的到期提醒。
        </Alert>
      ) : (
        <Stack gap="xs">
          {reminders.map((plan) => {
            const acc = accountMap[plan.accountId]
            const cat = categoryMap[plan.categoryId]
            return (
              <Alert
                key={plan.id}
                variant="light"
                color="orange"
                radius="md"
              >
                <Group
                  justify="space-between"
                  align="center"
                  wrap="wrap"
                  gap="sm"
                >
                  <Stack gap={2}>
                    <Group gap="xs" wrap="wrap">
                      <Text fw={600} size="sm">
                        {plan.name}
                      </Text>
                      <Badge size="sm" variant="outline" color="orange">
                        {formatCurrency(plan.amount, plan.currency)}
                      </Badge>
                      <Badge size="xs" variant="light" color="gray">
                        {formatRRuleLabel(plan.rrule)}
                      </Badge>
                    </Group>
                    <Text size="xs" c="dimmed">
                      到期日：{dayjs(plan.nextDueDate).format('YYYY-MM-DD')}
                      {acc ? ` · ${acc.name}` : ''}
                      {cat ? ` · ${cat.name}` : ''}
                    </Text>
                  </Stack>
                  <Button
                    size="xs"
                    color="orange"
                    leftSection={<IconCheck size={14} />}
                    onClick={() => onConfirm(plan)}
                  >
                    確認入帳
                  </Button>
                </Group>
              </Alert>
            )
          })}
        </Stack>
      )}
    </Box>
  )
}
