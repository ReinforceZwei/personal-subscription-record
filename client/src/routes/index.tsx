import { useMemo, useState } from 'react'
import { createFileRoute, Link, redirect } from '@tanstack/react-router'
import {
  Alert,
  Badge,
  Box,
  Button,
  Card,
  Container,
  Group,
  SimpleGrid,
  Skeleton,
  Stack,
  Text,
  Title,
} from '@mantine/core'
import { notifications } from '@mantine/notifications'
import {
  IconArrowsExchange,
  IconBellRinging,
  IconCalculator,
  IconCheck,
  IconPlus,
} from '@tabler/icons-react'
import dayjs from 'dayjs'
import { CurrencyCalculatorModal } from '@/components/CurrencyCalculatorModal'
import { TransactionModal } from '@/components/TransactionModal'
import {
  formatCurrency,
  pb,
  type Category,
  type Template,
} from '@/lib/pocketbase'
import {
  useCategories,
  useConfirmRecurringPlan,
  useReminders,
  useTemplates,
} from '@/lib/queries'
import type { TransactionMode } from '@/lib/transaction'

export const Route = createFileRoute('/')({
  beforeLoad: () => {
    if (!pb.authStore.isValid) {
      throw redirect({ to: '/login' })
    }
  },
  component: QuickAddPage,
})

function QuickAddPage() {
  const { data: templates = [], isLoading: templatesLoading } = useTemplates()
  const { data: categories = [], isLoading: categoriesLoading } =
    useCategories()
  const { data: reminders = [] } = useReminders()
  const confirmPlan = useConfirmRecurringPlan()

  const [txModalOpen, setTxModalOpen] = useState(false)
  const [txMode, setTxMode] = useState<TransactionMode>('expense')
  const [selectedTemplate, setSelectedTemplate] = useState<Template | null>(
    null,
  )
  const [selectedCategory, setSelectedCategory] = useState<Category | null>(
    null,
  )
  const [calcOpen, setCalcOpen] = useState(false)

  const enabledTemplates = useMemo(
    () =>
      templates
        .filter((t) => t.enabled)
        .sort((a, b) => a.weight - b.weight || a.name.localeCompare(b.name)),
    [templates],
  )

  const enabledCategories = useMemo(
    () =>
      categories
        .filter((c) => c.enabled)
        .sort((a, b) => a.weight - b.weight || a.name.localeCompare(b.name)),
    [categories],
  )

  const categoryMap = useMemo(
    () => Object.fromEntries(categories.map((c) => [c.id, c])),
    [categories],
  )

  const openBlankModal = (mode: TransactionMode) => {
    setSelectedTemplate(null)
    setSelectedCategory(null)
    setTxMode(mode)
    setTxModalOpen(true)
  }

  const openFromTemplate = (template: Template) => {
    setSelectedCategory(null)
    setSelectedTemplate(template)
    setTxMode(template.type)
    setTxModalOpen(true)
  }

  const openFromCategory = (category: Category) => {
    setSelectedTemplate(null)
    setSelectedCategory(category)
    setTxMode('expense')
    setTxModalOpen(true)
  }

  const handleQuickConfirmReminder = async (id: string, name: string) => {
    try {
      await confirmPlan.mutateAsync({ id })
      notifications.show({
        title: '已入帳',
        message: `已確認「${name}」定期交易`,
        color: 'teal',
      })
    } catch {
      notifications.show({
        title: '確認失敗',
        message: '無法確認此定期交易，請前往週期計畫頁面處理。',
        color: 'red',
      })
    }
  }

  return (
    <Container size="md" py="md">
      <Stack gap="lg">
        <Group justify="space-between" align="center" wrap="wrap">
          <Title order={2}>記帳</Title>
          <Group gap="xs">
            <Button
              leftSection={<IconPlus size={16} />}
              onClick={() => openBlankModal('expense')}
            >
              記一筆
            </Button>
            <Button
              variant="light"
              leftSection={<IconArrowsExchange size={16} />}
              onClick={() => openBlankModal('transfer')}
            >
              轉帳
            </Button>
            <Button
              variant="default"
              leftSection={<IconCalculator size={16} />}
              onClick={() => setCalcOpen(true)}
            >
              匯率計算機
            </Button>
          </Group>
        </Group>

        {reminders.length > 0 && (
          <Alert
            variant="light"
            color="orange"
            title={`待確認定期提醒 (${reminders.length})`}
            icon={<IconBellRinging size={18} />}
          >
            <Stack gap="xs" mt="xs">
              {reminders.map((plan) => (
                <Group
                  key={plan.id}
                  justify="space-between"
                  align="center"
                  wrap="wrap"
                >
                  <Group gap="xs">
                    <Text size="sm" fw={500}>
                      {plan.name}
                    </Text>
                    <Badge size="sm" variant="outline" color="orange">
                      {formatCurrency(plan.amount, plan.currency)}
                    </Badge>
                    <Text size="xs" c="dimmed">
                      到期：{dayjs(plan.nextDueDate).format('YYYY-MM-DD')}
                    </Text>
                  </Group>
                  <Button
                    size="xs"
                    variant="light"
                    color="orange"
                    leftSection={<IconCheck size={14} />}
                    loading={
                      confirmPlan.isPending &&
                      confirmPlan.variables?.id === plan.id
                    }
                    onClick={() =>
                      handleQuickConfirmReminder(plan.id, plan.name)
                    }
                  >
                    確認入帳
                  </Button>
                </Group>
              ))}
              <Group justify="flex-end">
                <Button
                  component={Link}
                  to="/subscriptions"
                  size="xs"
                  variant="subtle"
                >
                  前往週期計畫
                </Button>
              </Group>
            </Stack>
          </Alert>
        )}

        <Box>
          <Title order={4} mb="sm">
            常用範本
          </Title>
          {templatesLoading ? (
            <SimpleGrid cols={{ base: 2, sm: 3, md: 4 }} spacing="sm">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} height={76} radius="md" />
              ))}
            </SimpleGrid>
          ) : enabledTemplates.length === 0 ? (
            <Text size="sm" c="dimmed">
              尚無常用範本，可在「管理」頁面新增。
            </Text>
          ) : (
            <SimpleGrid cols={{ base: 2, sm: 3, md: 4 }} spacing="sm">
              {enabledTemplates.map((template) => {
                const cat = categoryMap[template.categoryId]
                return (
                  <Card
                    key={template.id}
                    withBorder
                    padding="sm"
                    radius="md"
                    style={{ cursor: 'pointer' }}
                    onClick={() => openFromTemplate(template)}
                  >
                    <Stack gap={4}>
                      <Group justify="space-between" wrap="nowrap" gap={6}>
                        <Group gap={6} wrap="nowrap" style={{ minWidth: 0 }}>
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
                          <Text fw={600} size="sm" truncate>
                            {template.name}
                          </Text>
                        </Group>
                        <Badge
                          size="xs"
                          variant="light"
                          color={template.type === 'income' ? 'teal' : 'blue'}
                        >
                          {template.type === 'income' ? '收入' : '支出'}
                        </Badge>
                      </Group>
                      <Text size="xs" c="dimmed">
                        {template.amount > 0
                          ? formatCurrency(template.amount, template.currency)
                          : '自訂金額'}
                      </Text>
                    </Stack>
                  </Card>
                )
              })}
            </SimpleGrid>
          )}
        </Box>

        <Box>
          <Title order={4} mb="sm">
            分類
          </Title>
          {categoriesLoading ? (
            <SimpleGrid cols={{ base: 2, sm: 3, md: 4 }} spacing="sm">
              {Array.from({ length: 8 }).map((_, i) => (
                <Skeleton key={i} height={56} radius="md" />
              ))}
            </SimpleGrid>
          ) : enabledCategories.length === 0 ? (
            <Text size="sm" c="dimmed">
              尚無分類，可在「管理」頁面新增。
            </Text>
          ) : (
            <SimpleGrid cols={{ base: 2, sm: 3, md: 4 }} spacing="sm">
              {enabledCategories.map((category) => (
                <Card
                  key={category.id}
                  withBorder
                  padding="sm"
                  radius="md"
                  style={{ cursor: 'pointer' }}
                  onClick={() => openFromCategory(category)}
                >
                  <Group gap="xs" wrap="nowrap">
                    <Box
                      w={12}
                      h={12}
                      style={{
                        borderRadius: '50%',
                        backgroundColor: category.color || '#228be6',
                        flexShrink: 0,
                      }}
                    />
                    <Text fw={500} size="sm" truncate>
                      {category.name}
                    </Text>
                  </Group>
                </Card>
              ))}
            </SimpleGrid>
          )}
        </Box>
      </Stack>

      <TransactionModal
        opened={txModalOpen}
        onClose={() => setTxModalOpen(false)}
        initialMode={txMode}
        initialTemplate={selectedTemplate}
        initialCategory={selectedCategory}
      />

      <CurrencyCalculatorModal
        opened={calcOpen}
        onClose={() => setCalcOpen(false)}
      />
    </Container>
  )
}
