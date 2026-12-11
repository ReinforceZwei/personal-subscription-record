import { useMemo } from 'react'
import { createFileRoute, redirect } from '@tanstack/react-router'
import { Button, Container, Group, Stack, Title } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { IconPlus } from '@tabler/icons-react'
import { openConfirmDeleteModal } from '@/components/ConfirmDeleteModal'
import { openConfirmReminderModal } from '@/features/subscriptions/ConfirmReminderModal'
import { openRecurringPlanModal } from '@/features/subscriptions/RecurringPlanModal'
import { RecurringPlansSection } from '@/features/subscriptions/RecurringPlansSection'
import { RemindersSection } from '@/features/subscriptions/RemindersSection'
import { pb, type RecurringPlan } from '@/lib/pocketbase'
import {
  useAccounts,
  useCategories,
  useDeleteRecurringPlan,
  usePayees,
  useRecurringPlans,
  useReminders,
  useTags,
  useUpdateRecurringPlan,
  useUserSettings,
} from '@/lib/queries'

export const Route = createFileRoute('/subscriptions')({
  beforeLoad: () => {
    if (!pb.authStore.isValid) {
      throw redirect({ to: '/login' })
    }
  },
  component: SubscriptionsPage,
})

function SubscriptionsPage() {
  const { data: reminders = [], isLoading: remindersLoading } = useReminders()
  const { data: plans = [], isLoading: plansLoading } = useRecurringPlans()
  const { data: accounts = [] } = useAccounts()
  const { data: categories = [] } = useCategories()
  const { data: payees = [] } = usePayees()
  const { data: tags = [] } = useTags()
  const { data: userSettings } = useUserSettings()
  const updatePlan = useUpdateRecurringPlan()
  const deletePlan = useDeleteRecurringPlan()

  const accountMap = useMemo(
    () => Object.fromEntries(accounts.map((a) => [a.id, a])),
    [accounts],
  )
  const categoryMap = useMemo(
    () => Object.fromEntries(categories.map((c) => [c.id, c])),
    [categories],
  )

  const handleToggleEnabled = async (plan: RecurringPlan, next: boolean) => {
    try {
      await updatePlan.mutateAsync({
        id: plan.id,
        input: { enabled: next },
      })
      notifications.show({
        title: next ? '已啟用' : '已停用',
        message: `「${plan.name}」已${next ? '啟用' : '停用'}`,
        color: 'teal',
      })
    } catch {
      notifications.show({
        title: '更新失敗',
        message: '無法切換計畫狀態',
        color: 'red',
      })
    }
  }

  const handleDeletePlan = (plan: RecurringPlan) => {
    openConfirmDeleteModal({
      title: '確認刪除週期計畫',
      message: `確定要刪除「${plan.name}」嗎？已建立的歷史交易紀錄不會受到影響。`,
      onConfirm: async () => {
        try {
          await deletePlan.mutateAsync(plan.id)
          notifications.show({
            title: '已刪除',
            message: `已刪除「${plan.name}」`,
            color: 'teal',
          })
        } catch {
          notifications.show({
            title: '刪除失敗',
            message: '無法刪除此週期計畫',
            color: 'red',
          })
        }
      },
    })
  }

  return (
    <Container size="md" py="md">
      <Stack gap="lg">
        <Group justify="space-between" align="center" wrap="wrap">
          <Title order={2}>週期計畫</Title>
          <Button
            leftSection={<IconPlus size={16} />}
            onClick={() =>
              openRecurringPlanModal({
                editingPlan: null,
                accounts,
                categories,
                payees,
                tags,
                favCurrencies: userSettings?.favCurrencies ?? [],
              })
            }
          >
            新增週期計畫
          </Button>
        </Group>

        <RemindersSection
          reminders={reminders}
          isLoading={remindersLoading}
          accountMap={accountMap}
          categoryMap={categoryMap}
          onConfirm={(plan) =>
            openConfirmReminderModal({
              plan,
              account: accountMap[plan.accountId],
            })
          }
        />

        <RecurringPlansSection
          plans={plans}
          isLoading={plansLoading}
          accountMap={accountMap}
          categoryMap={categoryMap}
          onToggleEnabled={handleToggleEnabled}
          onEdit={(plan) =>
            openRecurringPlanModal({
              editingPlan: plan,
              accounts,
              categories,
              payees,
              tags,
              favCurrencies: userSettings?.favCurrencies ?? [],
            })
          }
          onDelete={handleDeletePlan}
        />
      </Stack>
    </Container>
  )
}
