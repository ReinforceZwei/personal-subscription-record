import { useMemo, useState } from 'react'
import { createFileRoute, redirect } from '@tanstack/react-router'
import { Button, Container, Group, Stack, Title } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { IconPlus } from '@tabler/icons-react'
import { ConfirmDeleteModal } from '@/components/ConfirmDeleteModal'
import { ConfirmReminderModal } from '@/features/subscriptions/ConfirmReminderModal'
import { RecurringPlanModal } from '@/features/subscriptions/RecurringPlanModal'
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

  const [confirmingPlan, setConfirmingPlan] = useState<RecurringPlan | null>(
    null,
  )
  const [planModalOpen, setPlanModalOpen] = useState(false)
  const [editingPlan, setEditingPlan] = useState<RecurringPlan | null>(null)
  const [deletingPlan, setDeletingPlan] = useState<RecurringPlan | null>(null)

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

  const handleDeletePlan = async () => {
    if (!deletingPlan) return
    try {
      await deletePlan.mutateAsync(deletingPlan.id)
      notifications.show({
        title: '已刪除',
        message: `已刪除「${deletingPlan.name}」`,
        color: 'teal',
      })
      setDeletingPlan(null)
    } catch {
      notifications.show({
        title: '刪除失敗',
        message: '無法刪除此週期計畫',
        color: 'red',
      })
    }
  }

  return (
    <Container size="md" py="md">
      <Stack gap="lg">
        <Group justify="space-between" align="center" wrap="wrap">
          <Title order={2}>週期計畫</Title>
          <Button
            leftSection={<IconPlus size={16} />}
            onClick={() => {
              setEditingPlan(null)
              setPlanModalOpen(true)
            }}
          >
            新增週期計畫
          </Button>
        </Group>

        <RemindersSection
          reminders={reminders}
          isLoading={remindersLoading}
          accountMap={accountMap}
          categoryMap={categoryMap}
          onConfirm={setConfirmingPlan}
        />

        <RecurringPlansSection
          plans={plans}
          isLoading={plansLoading}
          accountMap={accountMap}
          categoryMap={categoryMap}
          onToggleEnabled={handleToggleEnabled}
          onEdit={(plan) => {
            setEditingPlan(plan)
            setPlanModalOpen(true)
          }}
          onDelete={setDeletingPlan}
        />
      </Stack>

      <ConfirmReminderModal
        plan={confirmingPlan}
        account={confirmingPlan ? accountMap[confirmingPlan.accountId] : undefined}
        onClose={() => setConfirmingPlan(null)}
      />

      <RecurringPlanModal
        opened={planModalOpen}
        editingPlan={editingPlan}
        accounts={accounts}
        categories={categories}
        payees={payees}
        tags={tags}
        favCurrencies={userSettings?.favCurrencies ?? []}
        onClose={() => {
          setPlanModalOpen(false)
          setEditingPlan(null)
        }}
      />

      <ConfirmDeleteModal
        opened={deletingPlan !== null}
        title="確認刪除週期計畫"
        message={`確定要刪除「${deletingPlan?.name ?? ''}」嗎？已建立的歷史交易紀錄不會受到影響。`}
        loading={deletePlan.isPending}
        onClose={() => setDeletingPlan(null)}
        onConfirm={handleDeletePlan}
      />
    </Container>
  )
}
