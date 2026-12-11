import { useMemo, useState } from 'react'
import {
  ActionIcon,
  Badge,
  Box,
  Button,
  Card,
  Group,
  Modal,
  MultiSelect,
  NumberInput,
  Select,
  Skeleton,
  Stack,
  Switch,
  Text,
  TextInput,
} from '@mantine/core'
import { DatePickerInput } from '@mantine/dates'
import { useForm } from '@mantine/form'
import { notifications } from '@mantine/notifications'
import { IconEdit, IconPlus, IconTrash } from '@tabler/icons-react'
import dayjs from 'dayjs'
import { ConfirmDeleteModal } from '@/components/ConfirmDeleteModal'
import { orderCurrencies } from '@/lib/currencies'
import {
  formatCurrency,
  fromMinorUnits,
  getCurrencyExponent,
  toMinorUnits,
  type Budget,
  type BudgetPeriod,
} from '@/lib/pocketbase'
import {
  useAccounts,
  useBudgets,
  useCategories,
  useCreateBudget,
  useDeleteBudget,
  usePayees,
  useTags,
  useUpdateBudget,
} from '@/lib/queries'
import { getErrorMessage, PERIOD_LABELS } from './constants'

/**
 * Budgets management tab: list, create, edit, and delete budgets.
 */
export function BudgetsTab({ favCurrencies }: { favCurrencies: string[] }) {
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

      <ConfirmDeleteModal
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
