import { useMemo, useState } from 'react'
import { createFileRoute, redirect, useRouter } from '@tanstack/react-router'
import {
  ActionIcon,
  Badge,
  Box,
  Button,
  Card,
  ColorInput,
  ColorSwatch,
  Container,
  Divider,
  Group,
  Modal,
  MultiSelect,
  NumberInput,
  Paper,
  SegmentedControl,
  Select,
  Skeleton,
  Stack,
  Switch,
  Tabs,
  Text,
  Textarea,
  TextInput,
  Title,
  useMantineColorScheme,
} from '@mantine/core'
import { DatePickerInput } from '@mantine/dates'
import { useForm } from '@mantine/form'
import { notifications } from '@mantine/notifications'
import {
  IconArrowDown,
  IconArrowUp,
  IconEdit,
  IconLogout,
  IconPlus,
  IconTrash,
} from '@tabler/icons-react'
import dayjs from 'dayjs'
import { COMMON_CURRENCIES, orderCurrencies } from '@/lib/currencies'
import {
  formatCurrency,
  fromMinorUnits,
  getCurrencyExponent,
  pb,
  toMinorUnits,
  type Account,
  type Budget,
  type BudgetPeriod,
  type Category,
  type ColorMode,
  type Payee,
  type Tag,
  type Template,
  type TransactionType,
} from '@/lib/pocketbase'
import { queryClient } from '@/lib/queryClient'
import {
  useAccounts,
  useBudgets,
  useCategories,
  useCreateAccount,
  useCreateBudget,
  useCreateCategory,
  useCreatePayee,
  useCreateTag,
  useCreateTemplate,
  useDeleteAccount,
  useDeleteBudget,
  useDeleteCategory,
  useDeletePayee,
  useDeleteTag,
  useDeleteTemplate,
  usePayees,
  useTags,
  useTemplates,
  useUpdateAccount,
  useUpdateBudget,
  useUpdateCategory,
  useUpdatePayee,
  useUpdateTag,
  useUpdateTemplate,
  useUpdateUserSettings,
  useUserSettings,
} from '@/lib/queries'

export const Route = createFileRoute('/manage')({
  beforeLoad: () => {
    if (!pb.authStore.isValid) {
      throw redirect({ to: '/login' })
    }
  },
  component: ManagePage,
})

const COLOR_SWATCHES = [
  '#228be6',
  '#12b886',
  '#40c057',
  '#fab005',
  '#fd7e14',
  '#fa5252',
  '#e64980',
  '#be4bdb',
  '#7950f2',
  '#4c6ef5',
  '#15aabf',
  '#868e96',
]

const PERIOD_LABELS: Record<BudgetPeriod, string> = {
  weekly: '每週',
  monthly: '每月',
  yearly: '每年',
}

function getErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message
  return '操作失敗，請稍後再試'
}

// ---------------------------------------------------------------------------
// Shared Delete Confirm Modal
// ---------------------------------------------------------------------------

function DeleteConfirmModal({
  opened,
  title,
  message,
  loading,
  onClose,
  onConfirm,
}: {
  opened: boolean
  title: string
  message: string
  loading: boolean
  onClose: () => void
  onConfirm: () => Promise<void>
}) {
  return (
    <Modal opened={opened} onClose={onClose} title={title} centered size="sm">
      <Stack gap="md">
        <Text size="sm">{message}</Text>
        <Group justify="flex-end" gap="sm">
          <Button variant="default" onClick={onClose} disabled={loading}>
            取消
          </Button>
          <Button color="red" loading={loading} onClick={() => void onConfirm()}>
            確認刪除
          </Button>
        </Group>
      </Stack>
    </Modal>
  )
}

// ---------------------------------------------------------------------------
// 1. Accounts Tab
// ---------------------------------------------------------------------------

function AccountsTab({ favCurrencies }: { favCurrencies: string[] }) {
  const { data: accounts = [], isLoading } = useAccounts()
  const createAccount = useCreateAccount()
  const updateAccount = useUpdateAccount()
  const deleteAccount = useDeleteAccount()

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<Account | null>(null)
  const [deleting, setDeleting] = useState<Account | null>(null)

  const form = useForm({
    initialValues: {
      name: '',
      currency: 'HKD',
      description: '',
      color: '#228be6',
      icon: '',
      enabled: true,
    },
    validate: {
      name: (val) => (!val.trim() ? '請輸入帳戶名稱' : null),
    },
  })

  const currencyOptions = useMemo(
    () =>
      orderCurrencies(favCurrencies).map((c) => ({
        value: c.code,
        label: c.name,
      })),
    [favCurrencies],
  )

  const openCreate = () => {
    setEditing(null)
    form.setValues({
      name: '',
      currency: favCurrencies[0] ?? 'HKD',
      description: '',
      color: '#228be6',
      icon: '',
      enabled: true,
    })
    form.clearErrors()
    setModalOpen(true)
  }

  const openEdit = (acc: Account) => {
    setEditing(acc)
    form.setValues({
      name: acc.name,
      currency: acc.currency || 'HKD',
      description: acc.description || '',
      color: acc.color || '#228be6',
      icon: acc.icon || '',
      enabled: acc.enabled,
    })
    form.clearErrors()
    setModalOpen(true)
  }

  const handleSubmit = async (values: typeof form.values) => {
    try {
      const input = {
        name: values.name.trim(),
        currency: values.currency.trim().toUpperCase(),
        description: values.description.trim(),
        color: values.color.trim(),
        icon: values.icon.trim(),
        enabled: values.enabled,
      }
      if (editing) {
        await updateAccount.mutateAsync({ id: editing.id, input })
        notifications.show({ message: '已更新帳戶', color: 'teal' })
      } else {
        await createAccount.mutateAsync(input)
        notifications.show({ message: '已新增帳戶', color: 'teal' })
      }
      setModalOpen(false)
    } catch (err) {
      notifications.show({ message: getErrorMessage(err), color: 'red' })
    }
  }

  const handleDelete = async () => {
    if (!deleting) return
    try {
      await deleteAccount.mutateAsync(deleting.id)
      notifications.show({ message: '已刪除帳戶', color: 'teal' })
      setDeleting(null)
    } catch (err) {
      notifications.show({ message: getErrorMessage(err), color: 'red' })
    }
  }

  return (
    <Stack gap="md">
      <Group justify="space-between">
        <Text size="sm" c="dimmed">
          共 {accounts.length} 個帳戶
        </Text>
        <Button
          size="xs"
          leftSection={<IconPlus size={14} />}
          onClick={openCreate}
        >
          新增帳戶
        </Button>
      </Group>

      {isLoading ? (
        <Stack gap="xs">
          <Skeleton height={64} radius="md" />
          <Skeleton height={64} radius="md" />
        </Stack>
      ) : accounts.length === 0 ? (
        <Card withBorder p="lg" radius="md">
          <Text c="dimmed" ta="center" size="sm">
            尚未建立任何帳戶
          </Text>
        </Card>
      ) : (
        <Stack gap="xs">
          {accounts.map((acc) => (
            <Card key={acc.id} withBorder p="sm" radius="md">
              <Group justify="space-between" wrap="nowrap">
                <Group gap="sm" wrap="nowrap" style={{ minWidth: 0 }}>
                  <ColorSwatch
                    color={acc.color || '#228be6'}
                    size={18}
                    withShadow={false}
                  />
                  <Box style={{ minWidth: 0 }}>
                    <Group gap="xs">
                      <Text fw={600} truncate>
                        {acc.name}
                      </Text>
                      <Badge size="xs" variant="light">
                        {acc.currency}
                      </Badge>
                      {!acc.enabled && (
                        <Badge size="xs" color="gray" variant="light">
                          停用
                        </Badge>
                      )}
                    </Group>
                    {acc.description && (
                      <Text size="xs" c="dimmed" truncate>
                        {acc.description}
                      </Text>
                    )}
                  </Box>
                </Group>
                <Group gap={4} wrap="nowrap">
                  <ActionIcon
                    variant="subtle"
                    onClick={() => openEdit(acc)}
                    aria-label="編輯帳戶"
                  >
                    <IconEdit size={16} />
                  </ActionIcon>
                  <ActionIcon
                    variant="subtle"
                    color="red"
                    onClick={() => setDeleting(acc)}
                    aria-label="刪除帳戶"
                  >
                    <IconTrash size={16} />
                  </ActionIcon>
                </Group>
              </Group>
            </Card>
          ))}
        </Stack>
      )}

      <Modal
        opened={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? '編輯帳戶' : '新增帳戶'}
        centered
      >
        <form onSubmit={form.onSubmit(handleSubmit)}>
          <Stack gap="sm">
            <TextInput
              label="帳戶名稱"
              required
              {...form.getInputProps('name')}
            />
            <Select
              label="幣別"
              required
              searchable
              data={currencyOptions}
              {...form.getInputProps('currency')}
              onChange={(val) => val && form.setFieldValue('currency', val)}
            />
            <ColorInput
              label="顏色"
              swatches={COLOR_SWATCHES}
              {...form.getInputProps('color')}
            />
            <TextInput
              label="圖示名稱（選填）"
              placeholder="例如 wallet"
              {...form.getInputProps('icon')}
            />
            <Textarea
              label="備註（選填）"
              rows={2}
              {...form.getInputProps('description')}
            />
            <Switch
              label="啟用此帳戶"
              {...form.getInputProps('enabled', { type: 'checkbox' })}
            />
            <Group justify="flex-end" mt="xs">
              <Button variant="default" onClick={() => setModalOpen(false)}>
                取消
              </Button>
              <Button
                type="submit"
                loading={createAccount.isPending || updateAccount.isPending}
              >
                儲存
              </Button>
            </Group>
          </Stack>
        </form>
      </Modal>

      <DeleteConfirmModal
        opened={Boolean(deleting)}
        title="刪除帳戶"
        message={`確定要刪除帳戶「${deleting?.name ?? ''}」嗎？`}
        loading={deleteAccount.isPending}
        onClose={() => setDeleting(null)}
        onConfirm={handleDelete}
      />
    </Stack>
  )
}

// ---------------------------------------------------------------------------
// 2. Categories Tab (with weight ordering)
// ---------------------------------------------------------------------------

function CategoriesTab() {
  const { data: categories = [], isLoading } = useCategories()
  const createCategory = useCreateCategory()
  const updateCategory = useUpdateCategory()
  const deleteCategory = useDeleteCategory()

  const sortedCategories = useMemo(
    () =>
      [...categories].sort(
        (a, b) => a.weight - b.weight || a.name.localeCompare(b.name),
      ),
    [categories],
  )

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<Category | null>(null)
  const [deleting, setDeleting] = useState<Category | null>(null)

  const form = useForm<{
    name: string
    description: string
    color: string
    icon: string
    weight: number | string
    enabled: boolean
  }>({
    initialValues: {
      name: '',
      description: '',
      color: '#12b886',
      icon: '',
      weight: 0,
      enabled: true,
    },
    validate: {
      name: (val) => (!val.trim() ? '請輸入分類名稱' : null),
    },
  })

  const openCreate = () => {
    setEditing(null)
    const maxWeight =
      sortedCategories.length > 0
        ? Math.max(...sortedCategories.map((c) => c.weight)) + 10
        : 0
    form.setValues({
      name: '',
      description: '',
      color: '#12b886',
      icon: '',
      weight: maxWeight,
      enabled: true,
    })
    form.clearErrors()
    setModalOpen(true)
  }

  const openEdit = (cat: Category) => {
    setEditing(cat)
    form.setValues({
      name: cat.name,
      description: cat.description || '',
      color: cat.color || '#12b886',
      icon: cat.icon || '',
      weight: cat.weight,
      enabled: cat.enabled,
    })
    form.clearErrors()
    setModalOpen(true)
  }

  const handleMove = async (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction
    if (targetIndex < 0 || targetIndex >= sortedCategories.length) return
    const current = sortedCategories[index]
    const swapWith = sortedCategories[targetIndex]
    const currentWeight = current.weight
    const swapWeight = swapWith.weight

    try {
      if (currentWeight === swapWeight) {
        // Normalize weights first if tied
        await Promise.all([
          updateCategory.mutateAsync({
            id: current.id,
            input: { weight: targetIndex * 10 },
          }),
          updateCategory.mutateAsync({
            id: swapWith.id,
            input: { weight: index * 10 },
          }),
        ])
      } else {
        await Promise.all([
          updateCategory.mutateAsync({
            id: current.id,
            input: { weight: swapWeight },
          }),
          updateCategory.mutateAsync({
            id: swapWith.id,
            input: { weight: currentWeight },
          }),
        ])
      }
    } catch (err) {
      notifications.show({ message: getErrorMessage(err), color: 'red' })
    }
  }

  const handleSubmit = async (values: typeof form.values) => {
    try {
      const input = {
        name: values.name.trim(),
        description: values.description.trim(),
        color: values.color.trim(),
        icon: values.icon.trim(),
        weight:
          typeof values.weight === 'number'
            ? Math.round(values.weight)
            : Number(values.weight) || 0,
        enabled: values.enabled,
      }
      if (editing) {
        await updateCategory.mutateAsync({ id: editing.id, input })
        notifications.show({ message: '已更新分類', color: 'teal' })
      } else {
        await createCategory.mutateAsync(input)
        notifications.show({ message: '已新增分類', color: 'teal' })
      }
      setModalOpen(false)
    } catch (err) {
      notifications.show({ message: getErrorMessage(err), color: 'red' })
    }
  }

  const handleDelete = async () => {
    if (!deleting) return
    try {
      await deleteCategory.mutateAsync(deleting.id)
      notifications.show({ message: '已刪除分類', color: 'teal' })
      setDeleting(null)
    } catch (err) {
      notifications.show({ message: getErrorMessage(err), color: 'red' })
    }
  }

  return (
    <Stack gap="md">
      <Group justify="space-between">
        <Text size="sm" c="dimmed">
          共 {sortedCategories.length} 個分類（依權重排序）
        </Text>
        <Button
          size="xs"
          leftSection={<IconPlus size={14} />}
          onClick={openCreate}
        >
          新增分類
        </Button>
      </Group>

      {isLoading ? (
        <Stack gap="xs">
          <Skeleton height={64} radius="md" />
          <Skeleton height={64} radius="md" />
        </Stack>
      ) : sortedCategories.length === 0 ? (
        <Card withBorder p="lg" radius="md">
          <Text c="dimmed" ta="center" size="sm">
            尚未建立任何分類
          </Text>
        </Card>
      ) : (
        <Stack gap="xs">
          {sortedCategories.map((cat, idx) => (
            <Card key={cat.id} withBorder p="sm" radius="md">
              <Group justify="space-between" wrap="nowrap">
                <Group gap="sm" wrap="nowrap" style={{ minWidth: 0 }}>
                  <ColorSwatch
                    color={cat.color || '#12b886'}
                    size={18}
                    withShadow={false}
                  />
                  <Box style={{ minWidth: 0 }}>
                    <Group gap="xs">
                      <Text fw={600} truncate>
                        {cat.name}
                      </Text>
                      <Badge size="xs" variant="outline" color="gray">
                        權重 {cat.weight}
                      </Badge>
                      {!cat.enabled && (
                        <Badge size="xs" color="gray" variant="light">
                          停用
                        </Badge>
                      )}
                    </Group>
                    {cat.description && (
                      <Text size="xs" c="dimmed" truncate>
                        {cat.description}
                      </Text>
                    )}
                  </Box>
                </Group>
                <Group gap={4} wrap="nowrap">
                  <ActionIcon
                    variant="subtle"
                    color="gray"
                    disabled={idx === 0 || updateCategory.isPending}
                    onClick={() => void handleMove(idx, -1)}
                    aria-label="上移"
                  >
                    <IconArrowUp size={16} />
                  </ActionIcon>
                  <ActionIcon
                    variant="subtle"
                    color="gray"
                    disabled={
                      idx === sortedCategories.length - 1 ||
                      updateCategory.isPending
                    }
                    onClick={() => void handleMove(idx, 1)}
                    aria-label="下移"
                  >
                    <IconArrowDown size={16} />
                  </ActionIcon>
                  <ActionIcon
                    variant="subtle"
                    onClick={() => openEdit(cat)}
                    aria-label="編輯分類"
                  >
                    <IconEdit size={16} />
                  </ActionIcon>
                  <ActionIcon
                    variant="subtle"
                    color="red"
                    onClick={() => setDeleting(cat)}
                    aria-label="刪除分類"
                  >
                    <IconTrash size={16} />
                  </ActionIcon>
                </Group>
              </Group>
            </Card>
          ))}
        </Stack>
      )}

      <Modal
        opened={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? '編輯分類' : '新增分類'}
        centered
      >
        <form onSubmit={form.onSubmit(handleSubmit)}>
          <Stack gap="sm">
            <TextInput
              label="分類名稱"
              required
              {...form.getInputProps('name')}
            />
            <ColorInput
              label="顏色"
              swatches={COLOR_SWATCHES}
              {...form.getInputProps('color')}
            />
            <NumberInput
              label="排序權重（數字越小越前面）"
              allowDecimal={false}
              {...form.getInputProps('weight')}
            />
            <TextInput
              label="圖示名稱（選填）"
              {...form.getInputProps('icon')}
            />
            <Textarea
              label="備註（選填）"
              rows={2}
              {...form.getInputProps('description')}
            />
            <Switch
              label="啟用此分類"
              {...form.getInputProps('enabled', { type: 'checkbox' })}
            />
            <Group justify="flex-end" mt="xs">
              <Button variant="default" onClick={() => setModalOpen(false)}>
                取消
              </Button>
              <Button
                type="submit"
                loading={createCategory.isPending || updateCategory.isPending}
              >
                儲存
              </Button>
            </Group>
          </Stack>
        </form>
      </Modal>

      <DeleteConfirmModal
        opened={Boolean(deleting)}
        title="刪除分類"
        message={`確定要刪除分類「${deleting?.name ?? ''}」嗎？`}
        loading={deleteCategory.isPending}
        onClose={() => setDeleting(null)}
        onConfirm={handleDelete}
      />
    </Stack>
  )
}

// ---------------------------------------------------------------------------
// 3. Templates Tab
// ---------------------------------------------------------------------------

function TemplatesTab({ favCurrencies }: { favCurrencies: string[] }) {
  const { data: templates = [], isLoading } = useTemplates()
  const { data: accounts = [] } = useAccounts()
  const { data: categories = [] } = useCategories()
  const { data: payees = [] } = usePayees()
  const { data: tags = [] } = useTags()

  const createTemplate = useCreateTemplate()
  const updateTemplate = useUpdateTemplate()
  const deleteTemplate = useDeleteTemplate()

  const sortedTemplates = useMemo(
    () =>
      [...templates].sort(
        (a, b) => a.weight - b.weight || a.name.localeCompare(b.name),
      ),
    [templates],
  )

  const accountMap = useMemo(
    () => Object.fromEntries(accounts.map((a) => [a.id, a])),
    [accounts],
  )
  const categoryMap = useMemo(
    () => Object.fromEntries(categories.map((c) => [c.id, c])),
    [categories],
  )
  const currencyOptions = useMemo(
    () =>
      orderCurrencies(favCurrencies).map((c) => ({
        value: c.code,
        label: c.name,
      })),
    [favCurrencies],
  )

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<Template | null>(null)
  const [deleting, setDeleting] = useState<Template | null>(null)

  const form = useForm<{
    name: string
    type: TransactionType
    transactionName: string
    transactionDescription: string
    currency: string
    amountMajor: number | string
    accountId: string
    categoryId: string
    payeeId: string
    tagIds: string[]
    weight: number | string
    enabled: boolean
  }>({
    initialValues: {
      name: '',
      type: 'expense',
      transactionName: '',
      transactionDescription: '',
      currency: 'HKD',
      amountMajor: 0,
      accountId: '',
      categoryId: '',
      payeeId: '',
      tagIds: [],
      weight: 0,
      enabled: true,
    },
    validate: {
      name: (val) => (!val.trim() ? '請輸入範本名稱' : null),
    },
  })

  const openCreate = () => {
    setEditing(null)
    form.setValues({
      name: '',
      type: 'expense',
      transactionName: '',
      transactionDescription: '',
      currency: favCurrencies[0] ?? 'HKD',
      amountMajor: 0,
      accountId: '',
      categoryId: '',
      payeeId: '',
      tagIds: [],
      weight: 0,
      enabled: true,
    })
    form.clearErrors()
    setModalOpen(true)
  }

  const openEdit = (tpl: Template) => {
    const cur = tpl.currency || favCurrencies[0] || 'HKD'
    setEditing(tpl)
    form.setValues({
      name: tpl.name,
      type: tpl.type,
      transactionName: tpl.transactionName || '',
      transactionDescription: tpl.transactionDescription || '',
      currency: cur,
      amountMajor: fromMinorUnits(tpl.amount, cur),
      accountId: tpl.accountId || '',
      categoryId: tpl.categoryId || '',
      payeeId: tpl.payeeId || '',
      tagIds: tpl.tagIds ?? [],
      weight: tpl.weight,
      enabled: tpl.enabled,
    })
    form.clearErrors()
    setModalOpen(true)
  }

  const handleSubmit = async (values: typeof form.values) => {
    const numAmount =
      typeof values.amountMajor === 'number'
        ? values.amountMajor
        : Number(values.amountMajor) || 0

    try {
      const input = {
        name: values.name.trim(),
        type: values.type,
        transactionName: values.transactionName.trim(),
        transactionDescription: values.transactionDescription.trim(),
        currency: values.currency.trim().toUpperCase(),
        amount: toMinorUnits(Math.max(0, numAmount), values.currency),
        accountId: values.accountId,
        categoryId: values.categoryId,
        payeeId: values.payeeId,
        tagIds: values.tagIds,
        weight:
          typeof values.weight === 'number'
            ? Math.round(values.weight)
            : Number(values.weight) || 0,
        enabled: values.enabled,
      }
      if (editing) {
        await updateTemplate.mutateAsync({ id: editing.id, input })
        notifications.show({ message: '已更新範本', color: 'teal' })
      } else {
        await createTemplate.mutateAsync(input)
        notifications.show({ message: '已新增範本', color: 'teal' })
      }
      setModalOpen(false)
    } catch (err) {
      notifications.show({ message: getErrorMessage(err), color: 'red' })
    }
  }

  const handleDelete = async () => {
    if (!deleting) return
    try {
      await deleteTemplate.mutateAsync(deleting.id)
      notifications.show({ message: '已刪除範本', color: 'teal' })
      setDeleting(null)
    } catch (err) {
      notifications.show({ message: getErrorMessage(err), color: 'red' })
    }
  }

  return (
    <Stack gap="md">
      <Group justify="space-between">
        <Text size="sm" c="dimmed">
          共 {sortedTemplates.length} 個範本
        </Text>
        <Button
          size="xs"
          leftSection={<IconPlus size={14} />}
          onClick={openCreate}
        >
          新增範本
        </Button>
      </Group>

      {isLoading ? (
        <Stack gap="xs">
          <Skeleton height={64} radius="md" />
          <Skeleton height={64} radius="md" />
        </Stack>
      ) : sortedTemplates.length === 0 ? (
        <Card withBorder p="lg" radius="md">
          <Text c="dimmed" ta="center" size="sm">
            尚未建立任何範本
          </Text>
        </Card>
      ) : (
        <Stack gap="xs">
          {sortedTemplates.map((tpl) => {
            const accName = accountMap[tpl.accountId]?.name
            const catName = categoryMap[tpl.categoryId]?.name
            return (
              <Card key={tpl.id} withBorder p="sm" radius="md">
                <Group justify="space-between" wrap="nowrap">
                  <Box style={{ minWidth: 0 }}>
                    <Group gap="xs">
                      <Text fw={600} truncate>
                        {tpl.name}
                      </Text>
                      <Badge
                        size="xs"
                        color={tpl.type === 'expense' ? 'red' : 'teal'}
                        variant="light"
                      >
                        {tpl.type === 'expense' ? '支出' : '收入'}
                      </Badge>
                      {tpl.amount > 0 && tpl.currency && (
                        <Badge size="xs" variant="outline">
                          {formatCurrency(tpl.amount, tpl.currency)}
                        </Badge>
                      )}
                      {!tpl.enabled && (
                        <Badge size="xs" color="gray" variant="light">
                          停用
                        </Badge>
                      )}
                    </Group>
                    <Text size="xs" c="dimmed" truncate mt={2}>
                      {[
                        tpl.transactionName,
                        accName,
                        catName,
                        `權重 ${tpl.weight}`,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </Text>
                  </Box>
                  <Group gap={4} wrap="nowrap">
                    <ActionIcon
                      variant="subtle"
                      onClick={() => openEdit(tpl)}
                      aria-label="編輯範本"
                    >
                      <IconEdit size={16} />
                    </ActionIcon>
                    <ActionIcon
                      variant="subtle"
                      color="red"
                      onClick={() => setDeleting(tpl)}
                      aria-label="刪除範本"
                    >
                      <IconTrash size={16} />
                    </ActionIcon>
                  </Group>
                </Group>
              </Card>
            )
          })}
        </Stack>
      )}

      <Modal
        opened={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? '編輯範本' : '新增範本'}
        centered
        size="md"
      >
        <form onSubmit={form.onSubmit(handleSubmit)}>
          <Stack gap="sm">
            <TextInput
              label="範本名稱"
              required
              {...form.getInputProps('name')}
            />
            <SegmentedControl
              value={form.values.type}
              onChange={(val) =>
                form.setFieldValue('type', val as TransactionType)
              }
              data={[
                { label: '支出', value: 'expense' },
                { label: '收入', value: 'income' },
              ]}
            />
            <Group grow>
              <Select
                label="幣別"
                searchable
                data={currencyOptions}
                {...form.getInputProps('currency')}
                onChange={(val) => val && form.setFieldValue('currency', val)}
              />
              <NumberInput
                label="預設金額"
                min={0}
                decimalScale={getCurrencyExponent(form.values.currency)}
                {...form.getInputProps('amountMajor')}
              />
            </Group>
            <TextInput
              label="預設交易名稱"
              {...form.getInputProps('transactionName')}
            />
            <Group grow>
              <Select
                label="預設帳戶"
                placeholder="不指定"
                searchable
                clearable
                data={accounts.map((a) => ({
                  value: a.id,
                  label: `${a.name} (${a.currency})`,
                }))}
                {...form.getInputProps('accountId')}
                value={form.values.accountId || null}
                onChange={(val) => form.setFieldValue('accountId', val ?? '')}
              />
              <Select
                label="預設分類"
                placeholder="不指定"
                searchable
                clearable
                data={categories.map((c) => ({
                  value: c.id,
                  label: c.name,
                }))}
                {...form.getInputProps('categoryId')}
                value={form.values.categoryId || null}
                onChange={(val) => form.setFieldValue('categoryId', val ?? '')}
              />
            </Group>
            <Select
              label="預設收款人"
              placeholder="不指定"
              searchable
              clearable
              data={payees.map((p) => ({
                value: p.id,
                label: p.name,
              }))}
              {...form.getInputProps('payeeId')}
              value={form.values.payeeId || null}
              onChange={(val) => form.setFieldValue('payeeId', val ?? '')}
            />
            <MultiSelect
              label="預設標籤"
              placeholder="選擇標籤"
              searchable
              clearable
              data={tags.map((t) => ({ value: t.id, label: t.name }))}
              {...form.getInputProps('tagIds')}
            />
            <NumberInput
              label="排序權重"
              allowDecimal={false}
              {...form.getInputProps('weight')}
            />
            <Textarea
              label="預設備註"
              rows={2}
              {...form.getInputProps('transactionDescription')}
            />
            <Switch
              label="啟用此範本"
              {...form.getInputProps('enabled', { type: 'checkbox' })}
            />
            <Group justify="flex-end" mt="xs">
              <Button variant="default" onClick={() => setModalOpen(false)}>
                取消
              </Button>
              <Button
                type="submit"
                loading={createTemplate.isPending || updateTemplate.isPending}
              >
                儲存
              </Button>
            </Group>
          </Stack>
        </form>
      </Modal>

      <DeleteConfirmModal
        opened={Boolean(deleting)}
        title="刪除範本"
        message={`確定要刪除範本「${deleting?.name ?? ''}」嗎？`}
        loading={deleteTemplate.isPending}
        onClose={() => setDeleting(null)}
        onConfirm={handleDelete}
      />
    </Stack>
  )
}

// ---------------------------------------------------------------------------
// 4. Budgets Tab
// ---------------------------------------------------------------------------

function BudgetsTab({ favCurrencies }: { favCurrencies: string[] }) {
  const { data: budgets = [], isLoading } = useBudgets()
  const { data: accounts = [] } = useAccounts()
  const { data: categories = [] } = useCategories()
  const { data: payees = [] } = usePayees()
  const { data: tags = [] } = useTags()

  const createBudget = useCreateBudget()
  const updateBudget = useUpdateBudget()
  const deleteBudget = useDeleteBudget()

  const currencyOptions = useMemo(
    () =>
      orderCurrencies(favCurrencies).map((c) => ({
        value: c.code,
        label: c.name,
      })),
    [favCurrencies],
  )

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<Budget | null>(null)
  const [deleting, setDeleting] = useState<Budget | null>(null)

  const form = useForm<{
    name: string
    currency: string
    amountMajor: number | string
    period: BudgetPeriod
    startDate: string
    categoryIds: string[]
    accountIds: string[]
    tagIds: string[]
    payeeIds: string[]
    enabled: boolean
  }>({
    initialValues: {
      name: '',
      currency: 'HKD',
      amountMajor: '',
      period: 'monthly',
      startDate: dayjs().startOf('month').format('YYYY-MM-DD'),
      categoryIds: [],
      accountIds: [],
      tagIds: [],
      payeeIds: [],
      enabled: true,
    },
    validate: {
      name: (val) => (!val.trim() ? '請輸入預算名稱' : null),
      amountMajor: (val) => {
        const num = typeof val === 'number' ? val : Number(val) || 0
        return num <= 0 ? '預算金額必須大於 0' : null
      },
      startDate: (val) => (!val ? '請選擇起始日期' : null),
    },
  })

  const openCreate = () => {
    setEditing(null)
    form.setValues({
      name: '',
      currency: favCurrencies[0] ?? 'HKD',
      amountMajor: '',
      period: 'monthly',
      startDate: dayjs().startOf('month').format('YYYY-MM-DD'),
      categoryIds: [],
      accountIds: [],
      tagIds: [],
      payeeIds: [],
      enabled: true,
    })
    form.clearErrors()
    setModalOpen(true)
  }

  const openEdit = (b: Budget) => {
    const cur = b.currency || 'HKD'
    setEditing(b)
    form.setValues({
      name: b.name,
      currency: cur,
      amountMajor: fromMinorUnits(b.amount, cur),
      period: b.period,
      startDate: b.startDate
        ? dayjs(b.startDate).format('YYYY-MM-DD')
        : dayjs().startOf('month').format('YYYY-MM-DD'),
      categoryIds: b.categoryIds ?? [],
      accountIds: b.accountIds ?? [],
      tagIds: b.tagIds ?? [],
      payeeIds: b.payeeIds ?? [],
      enabled: b.enabled,
    })
    form.clearErrors()
    setModalOpen(true)
  }

  const handleSubmit = async (values: typeof form.values) => {
    const numAmount =
      typeof values.amountMajor === 'number'
        ? values.amountMajor
        : Number(values.amountMajor) || 0

    try {
      const input = {
        name: values.name.trim(),
        currency: values.currency.trim().toUpperCase(),
        amount: toMinorUnits(numAmount, values.currency),
        period: values.period,
        startDate: new Date(`${values.startDate}T00:00:00.000Z`).toISOString(),
        categoryIds: values.categoryIds,
        accountIds: values.accountIds,
        tagIds: values.tagIds,
        payeeIds: values.payeeIds,
        enabled: values.enabled,
      }
      if (editing) {
        await updateBudget.mutateAsync({ id: editing.id, input })
        notifications.show({ message: '已更新預算', color: 'teal' })
      } else {
        await createBudget.mutateAsync(input)
        notifications.show({ message: '已新增預算', color: 'teal' })
      }
      setModalOpen(false)
    } catch (err) {
      notifications.show({ message: getErrorMessage(err), color: 'red' })
    }
  }

  const handleDelete = async () => {
    if (!deleting) return
    try {
      await deleteBudget.mutateAsync(deleting.id)
      notifications.show({ message: '已刪除預算', color: 'teal' })
      setDeleting(null)
    } catch (err) {
      notifications.show({ message: getErrorMessage(err), color: 'red' })
    }
  }

  return (
    <Stack gap="md">
      <Group justify="space-between">
        <Text size="sm" c="dimmed">
          共 {budgets.length} 項預算
        </Text>
        <Button
          size="xs"
          leftSection={<IconPlus size={14} />}
          onClick={openCreate}
        >
          新增預算
        </Button>
      </Group>

      {isLoading ? (
        <Stack gap="xs">
          <Skeleton height={64} radius="md" />
          <Skeleton height={64} radius="md" />
        </Stack>
      ) : budgets.length === 0 ? (
        <Card withBorder p="lg" radius="md">
          <Text c="dimmed" ta="center" size="sm">
            尚未建立任何預算
          </Text>
        </Card>
      ) : (
        <Stack gap="xs">
          {budgets.map((b) => (
            <Card key={b.id} withBorder p="sm" radius="md">
              <Group justify="space-between" wrap="nowrap">
                <Box style={{ minWidth: 0 }}>
                  <Group gap="xs">
                    <Text fw={600} truncate>
                      {b.name}
                    </Text>
                    <Badge size="xs" variant="light">
                      {PERIOD_LABELS[b.period] ?? b.period}
                    </Badge>
                    <Badge size="xs" variant="outline">
                      {formatCurrency(b.amount, b.currency)}
                    </Badge>
                    {!b.enabled && (
                      <Badge size="xs" color="gray" variant="light">
                        停用
                      </Badge>
                    )}
                  </Group>
                  <Text size="xs" c="dimmed" mt={2}>
                    起始日 {dayjs(b.startDate).format('YYYY-MM-DD')}
                    {(b.categoryIds?.length ?? 0) > 0 &&
                      ` · ${b.categoryIds.length} 個分類`}
                    {(b.accountIds?.length ?? 0) > 0 &&
                      ` · ${b.accountIds.length} 個帳戶`}
                    {(b.tagIds?.length ?? 0) > 0 &&
                      ` · ${b.tagIds.length} 個標籤`}
                    {(b.payeeIds?.length ?? 0) > 0 &&
                      ` · ${b.payeeIds.length} 個收款人`}
                  </Text>
                </Box>
                <Group gap={4} wrap="nowrap">
                  <ActionIcon
                    variant="subtle"
                    onClick={() => openEdit(b)}
                    aria-label="編輯預算"
                  >
                    <IconEdit size={16} />
                  </ActionIcon>
                  <ActionIcon
                    variant="subtle"
                    color="red"
                    onClick={() => setDeleting(b)}
                    aria-label="刪除預算"
                  >
                    <IconTrash size={16} />
                  </ActionIcon>
                </Group>
              </Group>
            </Card>
          ))}
        </Stack>
      )}

      <Modal
        opened={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? '編輯預算' : '新增預算'}
        centered
        size="md"
      >
        <form onSubmit={form.onSubmit(handleSubmit)}>
          <Stack gap="sm">
            <TextInput
              label="預算名稱"
              required
              {...form.getInputProps('name')}
            />
            <Group grow>
              <Select
                label="幣別"
                required
                searchable
                data={currencyOptions}
                {...form.getInputProps('currency')}
                onChange={(val) => val && form.setFieldValue('currency', val)}
              />
              <NumberInput
                label="預算金額"
                required
                min={0}
                decimalScale={getCurrencyExponent(form.values.currency)}
                {...form.getInputProps('amountMajor')}
              />
            </Group>
            <Group grow>
              <Select
                label="週期"
                required
                data={[
                  { value: 'weekly', label: '每週' },
                  { value: 'monthly', label: '每月' },
                  { value: 'yearly', label: '每年' },
                ]}
                {...form.getInputProps('period')}
                onChange={(val) =>
                  val && form.setFieldValue('period', val as BudgetPeriod)
                }
              />
              <DatePickerInput
                label="起始日期"
                required
                valueFormat="YYYY-MM-DD"
                {...form.getInputProps('startDate')}
                value={form.values.startDate || null}
                onChange={(val) =>
                  form.setFieldValue(
                    'startDate',
                    val ? dayjs(val).format('YYYY-MM-DD') : '',
                  )
                }
              />
            </Group>
            <MultiSelect
              label="限定分類（留空表示全部）"
              searchable
              clearable
              data={categories.map((c) => ({ value: c.id, label: c.name }))}
              {...form.getInputProps('categoryIds')}
            />
            <MultiSelect
              label="限定帳戶（留空表示全部）"
              searchable
              clearable
              data={accounts.map((a) => ({
                value: a.id,
                label: `${a.name} (${a.currency})`,
              }))}
              {...form.getInputProps('accountIds')}
            />
            <MultiSelect
              label="限定標籤（留空表示全部）"
              searchable
              clearable
              data={tags.map((t) => ({ value: t.id, label: t.name }))}
              {...form.getInputProps('tagIds')}
            />
            <MultiSelect
              label="限定收款人（留空表示全部）"
              searchable
              clearable
              data={payees.map((p) => ({ value: p.id, label: p.name }))}
              {...form.getInputProps('payeeIds')}
            />
            <Switch
              label="啟用此預算"
              {...form.getInputProps('enabled', { type: 'checkbox' })}
            />
            <Group justify="flex-end" mt="xs">
              <Button variant="default" onClick={() => setModalOpen(false)}>
                取消
              </Button>
              <Button
                type="submit"
                loading={createBudget.isPending || updateBudget.isPending}
              >
                儲存
              </Button>
            </Group>
          </Stack>
        </form>
      </Modal>

      <DeleteConfirmModal
        opened={Boolean(deleting)}
        title="刪除預算"
        message={`確定要刪除預算「${deleting?.name ?? ''}」嗎？`}
        loading={deleteBudget.isPending}
        onClose={() => setDeleting(null)}
        onConfirm={handleDelete}
      />
    </Stack>
  )
}

// ---------------------------------------------------------------------------
// 5. Tags Tab
// ---------------------------------------------------------------------------

function TagsTab() {
  const { data: tags = [], isLoading } = useTags()
  const createTag = useCreateTag()
  const updateTag = useUpdateTag()
  const deleteTag = useDeleteTag()

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<Tag | null>(null)
  const [deleting, setDeleting] = useState<Tag | null>(null)

  const form = useForm({
    initialValues: {
      name: '',
      color: '#7950f2',
      enabled: true,
    },
    validate: {
      name: (val) => (!val.trim() ? '請輸入標籤名稱' : null),
    },
  })

  const openCreate = () => {
    setEditing(null)
    form.setValues({
      name: '',
      color: '#7950f2',
      enabled: true,
    })
    form.clearErrors()
    setModalOpen(true)
  }

  const openEdit = (tag: Tag) => {
    setEditing(tag)
    form.setValues({
      name: tag.name,
      color: tag.color || '#7950f2',
      enabled: tag.enabled,
    })
    form.clearErrors()
    setModalOpen(true)
  }

  const handleSubmit = async (values: typeof form.values) => {
    try {
      const input = {
        name: values.name.trim(),
        color: values.color.trim(),
        enabled: values.enabled,
      }
      if (editing) {
        await updateTag.mutateAsync({ id: editing.id, input })
        notifications.show({ message: '已更新標籤', color: 'teal' })
      } else {
        await createTag.mutateAsync(input)
        notifications.show({ message: '已新增標籤', color: 'teal' })
      }
      setModalOpen(false)
    } catch (err) {
      notifications.show({ message: getErrorMessage(err), color: 'red' })
    }
  }

  const handleDelete = async () => {
    if (!deleting) return
    try {
      await deleteTag.mutateAsync(deleting.id)
      notifications.show({ message: '已刪除標籤', color: 'teal' })
      setDeleting(null)
    } catch (err) {
      notifications.show({ message: getErrorMessage(err), color: 'red' })
    }
  }

  return (
    <Stack gap="md">
      <Group justify="space-between">
        <Text size="sm" c="dimmed">
          共 {tags.length} 個標籤
        </Text>
        <Button
          size="xs"
          leftSection={<IconPlus size={14} />}
          onClick={openCreate}
        >
          新增標籤
        </Button>
      </Group>

      {isLoading ? (
        <Stack gap="xs">
          <Skeleton height={56} radius="md" />
          <Skeleton height={56} radius="md" />
        </Stack>
      ) : tags.length === 0 ? (
        <Card withBorder p="lg" radius="md">
          <Text c="dimmed" ta="center" size="sm">
            尚未建立任何標籤
          </Text>
        </Card>
      ) : (
        <Stack gap="xs">
          {tags.map((tag) => (
            <Card key={tag.id} withBorder p="sm" radius="md">
              <Group justify="space-between" wrap="nowrap">
                <Group gap="sm" wrap="nowrap" style={{ minWidth: 0 }}>
                  <ColorSwatch
                    color={tag.color || '#7950f2'}
                    size={16}
                    withShadow={false}
                  />
                  <Text fw={600} truncate>
                    {tag.name}
                  </Text>
                  {!tag.enabled && (
                    <Badge size="xs" color="gray" variant="light">
                      停用
                    </Badge>
                  )}
                </Group>
                <Group gap={4} wrap="nowrap">
                  <ActionIcon
                    variant="subtle"
                    onClick={() => openEdit(tag)}
                    aria-label="編輯標籤"
                  >
                    <IconEdit size={16} />
                  </ActionIcon>
                  <ActionIcon
                    variant="subtle"
                    color="red"
                    onClick={() => setDeleting(tag)}
                    aria-label="刪除標籤"
                  >
                    <IconTrash size={16} />
                  </ActionIcon>
                </Group>
              </Group>
            </Card>
          ))}
        </Stack>
      )}

      <Modal
        opened={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? '編輯標籤' : '新增標籤'}
        centered
      >
        <form onSubmit={form.onSubmit(handleSubmit)}>
          <Stack gap="sm">
            <TextInput
              label="標籤名稱"
              required
              {...form.getInputProps('name')}
            />
            <ColorInput
              label="顏色"
              swatches={COLOR_SWATCHES}
              {...form.getInputProps('color')}
            />
            <Switch
              label="啟用此標籤"
              {...form.getInputProps('enabled', { type: 'checkbox' })}
            />
            <Group justify="flex-end" mt="xs">
              <Button variant="default" onClick={() => setModalOpen(false)}>
                取消
              </Button>
              <Button
                type="submit"
                loading={createTag.isPending || updateTag.isPending}
              >
                儲存
              </Button>
            </Group>
          </Stack>
        </form>
      </Modal>

      <DeleteConfirmModal
        opened={Boolean(deleting)}
        title="刪除標籤"
        message={`確定要刪除標籤「${deleting?.name ?? ''}」嗎？`}
        loading={deleteTag.isPending}
        onClose={() => setDeleting(null)}
        onConfirm={handleDelete}
      />
    </Stack>
  )
}

// ---------------------------------------------------------------------------
// 6. Payees Tab
// ---------------------------------------------------------------------------

function PayeesTab() {
  const { data: payees = [], isLoading } = usePayees()
  const createPayee = useCreatePayee()
  const updatePayee = useUpdatePayee()
  const deletePayee = useDeletePayee()

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<Payee | null>(null)
  const [deleting, setDeleting] = useState<Payee | null>(null)

  const form = useForm({
    initialValues: {
      name: '',
      description: '',
      enabled: true,
    },
    validate: {
      name: (val) => (!val.trim() ? '請輸入收款人名稱' : null),
    },
  })

  const openCreate = () => {
    setEditing(null)
    form.setValues({
      name: '',
      description: '',
      enabled: true,
    })
    form.clearErrors()
    setModalOpen(true)
  }

  const openEdit = (payee: Payee) => {
    setEditing(payee)
    form.setValues({
      name: payee.name,
      description: payee.description || '',
      enabled: payee.enabled,
    })
    form.clearErrors()
    setModalOpen(true)
  }

  const handleSubmit = async (values: typeof form.values) => {
    try {
      const input = {
        name: values.name.trim(),
        description: values.description.trim(),
        enabled: values.enabled,
      }
      if (editing) {
        await updatePayee.mutateAsync({ id: editing.id, input })
        notifications.show({ message: '已更新收款人', color: 'teal' })
      } else {
        await createPayee.mutateAsync(input)
        notifications.show({ message: '已新增收款人', color: 'teal' })
      }
      setModalOpen(false)
    } catch (err) {
      notifications.show({ message: getErrorMessage(err), color: 'red' })
    }
  }

  const handleDelete = async () => {
    if (!deleting) return
    try {
      await deletePayee.mutateAsync(deleting.id)
      notifications.show({ message: '已刪除收款人', color: 'teal' })
      setDeleting(null)
    } catch (err) {
      notifications.show({ message: getErrorMessage(err), color: 'red' })
    }
  }

  return (
    <Stack gap="md">
      <Group justify="space-between">
        <Text size="sm" c="dimmed">
          共 {payees.length} 個收款人
        </Text>
        <Button
          size="xs"
          leftSection={<IconPlus size={14} />}
          onClick={openCreate}
        >
          新增收款人
        </Button>
      </Group>

      {isLoading ? (
        <Stack gap="xs">
          <Skeleton height={56} radius="md" />
          <Skeleton height={56} radius="md" />
        </Stack>
      ) : payees.length === 0 ? (
        <Card withBorder p="lg" radius="md">
          <Text c="dimmed" ta="center" size="sm">
            尚未建立任何收款人
          </Text>
        </Card>
      ) : (
        <Stack gap="xs">
          {payees.map((payee) => (
            <Card key={payee.id} withBorder p="sm" radius="md">
              <Group justify="space-between" wrap="nowrap">
                <Box style={{ minWidth: 0 }}>
                  <Group gap="xs">
                    <Text fw={600} truncate>
                      {payee.name}
                    </Text>
                    {!payee.enabled && (
                      <Badge size="xs" color="gray" variant="light">
                        停用
                      </Badge>
                    )}
                  </Group>
                  {payee.description && (
                    <Text size="xs" c="dimmed" truncate>
                      {payee.description}
                    </Text>
                  )}
                </Box>
                <Group gap={4} wrap="nowrap">
                  <ActionIcon
                    variant="subtle"
                    onClick={() => openEdit(payee)}
                    aria-label="編輯收款人"
                  >
                    <IconEdit size={16} />
                  </ActionIcon>
                  <ActionIcon
                    variant="subtle"
                    color="red"
                    onClick={() => setDeleting(payee)}
                    aria-label="刪除收款人"
                  >
                    <IconTrash size={16} />
                  </ActionIcon>
                </Group>
              </Group>
            </Card>
          ))}
        </Stack>
      )}

      <Modal
        opened={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? '編輯收款人' : '新增收款人'}
        centered
      >
        <form onSubmit={form.onSubmit(handleSubmit)}>
          <Stack gap="sm">
            <TextInput
              label="收款人名稱"
              required
              {...form.getInputProps('name')}
            />
            <Textarea
              label="備註（選填）"
              rows={2}
              {...form.getInputProps('description')}
            />
            <Switch
              label="啟用此收款人"
              {...form.getInputProps('enabled', { type: 'checkbox' })}
            />
            <Group justify="flex-end" mt="xs">
              <Button variant="default" onClick={() => setModalOpen(false)}>
                取消
              </Button>
              <Button
                type="submit"
                loading={createPayee.isPending || updatePayee.isPending}
              >
                儲存
              </Button>
            </Group>
          </Stack>
        </form>
      </Modal>

      <DeleteConfirmModal
        opened={Boolean(deleting)}
        title="刪除收款人"
        message={`確定要刪除收款人「${deleting?.name ?? ''}」嗎？`}
        loading={deletePayee.isPending}
        onClose={() => setDeleting(null)}
        onConfirm={handleDelete}
      />
    </Stack>
  )
}

// ---------------------------------------------------------------------------
// 7. Settings Tab
// ---------------------------------------------------------------------------

function SettingsTab() {
  const router = useRouter()
  const { setColorScheme } = useMantineColorScheme()
  const { data: userSettings, isLoading } = useUserSettings()
  const updateUserSettings = useUpdateUserSettings()

  const [draftFavCurrencies, setDraftFavCurrencies] = useState<string[] | null>(
    null,
  )

  const colorMode: ColorMode = userSettings?.colorMode ?? 'system'
  const favCurrencies =
    draftFavCurrencies ?? userSettings?.favCurrencies ?? ['HKD', 'USD', 'JPY']

  const currencyOptions = useMemo(
    () =>
      COMMON_CURRENCIES.map((c) => ({
        value: c.code,
        label: c.name,
      })),
    [],
  )

  const handleColorModeChange = async (val: string) => {
    const next = val as ColorMode
    setColorScheme(next === 'system' ? 'auto' : next)
    try {
      await updateUserSettings.mutateAsync({
        id: userSettings?.id,
        colorMode: next,
      })
      notifications.show({ message: '已更新外觀模式', color: 'teal' })
    } catch (err) {
      notifications.show({ message: getErrorMessage(err), color: 'red' })
    }
  }

  const handleSaveFavCurrencies = async () => {
    try {
      await updateUserSettings.mutateAsync({
        id: userSettings?.id,
        favCurrencies,
      })
      setDraftFavCurrencies(null)
      notifications.show({ message: '已儲存常用幣別', color: 'teal' })
    } catch (err) {
      notifications.show({ message: getErrorMessage(err), color: 'red' })
    }
  }

  const handleLogout = async () => {
    pb.authStore.clear()
    queryClient.clear()
    await router.navigate({ to: '/login' })
  }

  if (isLoading) {
    return (
      <Stack gap="md">
        <Skeleton height={120} radius="md" />
        <Skeleton height={140} radius="md" />
      </Stack>
    )
  }

  return (
    <Stack gap="md">
      <Paper withBorder p="md" radius="md">
        <Stack gap="sm">
          <Title order={4}>外觀設定</Title>
          <Text size="sm" c="dimmed">
            選擇介面顯示模式，會同步儲存至您的帳號設定。
          </Text>
          <SegmentedControl
            value={colorMode}
            onChange={(val) => void handleColorModeChange(val)}
            data={[
              { label: '淺色', value: 'light' },
              { label: '深色', value: 'dark' },
              { label: '跟隨系統', value: 'system' },
            ]}
          />
        </Stack>
      </Paper>

      <Paper withBorder p="md" radius="md">
        <Stack gap="sm">
          <Title order={4}>常用幣別</Title>
          <Text size="sm" c="dimmed">
            選取的幣別會優先顯示於記帳、帳戶及篩選下拉選單最上方。
          </Text>
          <MultiSelect
            label="常用幣別順序"
            searchable
            data={currencyOptions}
            value={favCurrencies}
            onChange={setDraftFavCurrencies}
          />
          <Group justify="flex-end">
            <Button
              size="sm"
              loading={updateUserSettings.isPending}
              disabled={draftFavCurrencies === null}
              onClick={() => void handleSaveFavCurrencies()}
            >
              儲存常用幣別
            </Button>
          </Group>
        </Stack>
      </Paper>

      <Paper withBorder p="md" radius="md">
        <Stack gap="sm">
          <Title order={4}>帳號與工作階段</Title>
          {pb.authStore.record?.email && (
            <Text size="sm" c="dimmed">
              目前登入帳號：{String(pb.authStore.record.email)}
            </Text>
          )}
          <Divider />
          <Group justify="flex-start">
            <Button
              color="red"
              variant="light"
              leftSection={<IconLogout size={16} />}
              onClick={() => void handleLogout()}
            >
              登出
            </Button>
          </Group>
        </Stack>
      </Paper>
    </Stack>
  )
}

// ---------------------------------------------------------------------------
// Main Page
// ---------------------------------------------------------------------------

function ManagePage() {
  const { data: userSettings } = useUserSettings()
  const favCurrencies = userSettings?.favCurrencies ?? ['HKD', 'USD', 'JPY']

  return (
    <Container size="md" py="md">
      <Stack gap="md">
        <Title order={2}>管理</Title>

        <Tabs defaultValue="accounts" keepMounted={false}>
          <Box style={{ overflowX: 'auto' }} pb={4}>
            <Tabs.List style={{ flexWrap: 'nowrap', width: 'max-content', minWidth: '100%' }}>
              <Tabs.Tab value="accounts">帳戶</Tabs.Tab>
              <Tabs.Tab value="categories">分類</Tabs.Tab>
              <Tabs.Tab value="templates">範本</Tabs.Tab>
              <Tabs.Tab value="budgets">預算</Tabs.Tab>
              <Tabs.Tab value="tags">標籤</Tabs.Tab>
              <Tabs.Tab value="payees">收款人</Tabs.Tab>
              <Tabs.Tab value="settings">設定</Tabs.Tab>
            </Tabs.List>
          </Box>

          <Tabs.Panel value="accounts" pt="md">
            <AccountsTab favCurrencies={favCurrencies} />
          </Tabs.Panel>

          <Tabs.Panel value="categories" pt="md">
            <CategoriesTab />
          </Tabs.Panel>

          <Tabs.Panel value="templates" pt="md">
            <TemplatesTab favCurrencies={favCurrencies} />
          </Tabs.Panel>

          <Tabs.Panel value="budgets" pt="md">
            <BudgetsTab favCurrencies={favCurrencies} />
          </Tabs.Panel>

          <Tabs.Panel value="tags" pt="md">
            <TagsTab />
          </Tabs.Panel>

          <Tabs.Panel value="payees" pt="md">
            <PayeesTab />
          </Tabs.Panel>

          <Tabs.Panel value="settings" pt="md">
            <SettingsTab />
          </Tabs.Panel>
        </Tabs>
      </Stack>
    </Container>
  )
}
