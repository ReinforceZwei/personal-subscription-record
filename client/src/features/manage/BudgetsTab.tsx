import { useMemo } from 'react'
import {
  ActionIcon,
  Badge,
  Box,
  Button,
  Card,
  ColorInput,
  ColorSwatch,
  Group,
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
import { modals } from '@mantine/modals'
import { notifications } from '@mantine/notifications'
import { IconEdit, IconPlus, IconTrash } from '@tabler/icons-react'
import dayjs from 'dayjs'
import { openConfirmDeleteModal } from '@/components/ConfirmDeleteModal'
import { ModalFormLayout } from '@/components/ModalFormLayout'
import { MODAL_FORM_STYLES } from '@/components/modalStyles'
import { orderCurrencies } from '@/lib/currencies'
import {
  formatCurrency,
  fromMinorUnits,
  getCurrencyExponent,
  toMinorUnits,
  type Account,
  type Budget,
  type BudgetPeriod,
  type Category,
  type Payee,
  type Tag,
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
import { COLOR_SWATCHES, getErrorMessage, PERIOD_LABELS } from './constants'

function BudgetFormModal({
  editing,
  favCurrencies,
  accounts,
  categories,
  payees,
  tags,
  onClose,
}: {
  editing: Budget | null
  favCurrencies: string[]
  accounts: Account[]
  categories: Category[]
  payees: Payee[]
  tags: Tag[]
  onClose: () => void
}) {
  const createBudget = useCreateBudget()
  const updateBudget = useUpdateBudget()

  const currencyOptions = useMemo(
    () =>
      orderCurrencies(favCurrencies).map((c) => ({
        value: c.code,
        label: c.name,
      })),
    [favCurrencies],
  )

  const initialCurrency = editing?.currency || favCurrencies[0] || 'HKD'

  const form = useForm<{
    name: string
    color: string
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
      name: editing?.name ?? '',
      color: editing?.color || '#228be6',
      currency: initialCurrency,
      amountMajor: editing ? fromMinorUnits(editing.amount, initialCurrency) : '',
      period: editing?.period ?? 'monthly',
      startDate: editing?.startDate
        ? dayjs(editing.startDate).format('YYYY-MM-DD')
        : dayjs().startOf('month').format('YYYY-MM-DD'),
      categoryIds: editing?.categoryIds ?? [],
      accountIds: editing?.accountIds ?? [],
      tagIds: editing?.tagIds ?? [],
      payeeIds: editing?.payeeIds ?? [],
      enabled: editing ? editing.enabled : true,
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

  const handleSubmit = async (values: typeof form.values) => {
    const numAmount =
      typeof values.amountMajor === 'number'
        ? values.amountMajor
        : Number(values.amountMajor) || 0

    try {
      const input = {
        name: values.name.trim(),
        color: values.color.trim(),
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
      onClose()
    } catch (err) {
      notifications.show({ message: getErrorMessage(err), color: 'red' })
    }
  }

  return (
    <ModalFormLayout
      onSubmit={form.onSubmit(handleSubmit)}
      onCancel={onClose}
      loading={createBudget.isPending || updateBudget.isPending}
    >
      <TextInput
        label="預算名稱"
        required
        {...form.getInputProps('name')}
      />
      <ColorInput
        label="顏色"
        swatches={COLOR_SWATCHES}
        {...form.getInputProps('color')}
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
    </ModalFormLayout>
  )
}

/**
 * Budgets management tab: list, create, edit, and delete budgets.
 */
export function BudgetsTab({ favCurrencies }: { favCurrencies: string[] }) {
  const { data: budgets = [], isLoading } = useBudgets()
  const { data: accounts = [] } = useAccounts()
  const { data: categories = [] } = useCategories()
  const { data: payees = [] } = usePayees()
  const { data: tags = [] } = useTags()
  const deleteBudget = useDeleteBudget()

  const openModal = (editing: Budget | null) => {
    const id = modals.open({
      title: editing ? '編輯預算' : '新增預算',
      centered: true,
      size: 'md',
      styles: MODAL_FORM_STYLES,
      children: (
        <BudgetFormModal
          editing={editing}
          favCurrencies={favCurrencies}
          accounts={accounts}
          categories={categories}
          payees={payees}
          tags={tags}
          onClose={() => modals.close(id)}
        />
      ),
    })
  }

  const handleDelete = (b: Budget) => {
    openConfirmDeleteModal({
      title: '刪除預算',
      message: `確定要刪除預算「${b.name}」嗎？`,
      onConfirm: async () => {
        try {
          await deleteBudget.mutateAsync(b.id)
          notifications.show({ message: '已刪除預算', color: 'teal' })
        } catch (err) {
          notifications.show({ message: getErrorMessage(err), color: 'red' })
        }
      },
    })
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
          onClick={() => openModal(null)}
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
                <Group gap="sm" wrap="nowrap" style={{ minWidth: 0 }}>
                  {b.color && (
                    <ColorSwatch
                      color={b.color}
                      size={16}
                      withShadow={false}
                    />
                  )}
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
                </Group>
                <Group gap={4} wrap="nowrap">
                  <ActionIcon
                    variant="subtle"
                    onClick={() => openModal(b)}
                    aria-label="編輯預算"
                  >
                    <IconEdit size={16} />
                  </ActionIcon>
                  <ActionIcon
                    variant="subtle"
                    color="red"
                    onClick={() => handleDelete(b)}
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
    </Stack>
  )
}
