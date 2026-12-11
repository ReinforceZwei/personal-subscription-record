import { useMemo } from 'react'
import {
  ActionIcon,
  Badge,
  Box,
  Button,
  Card,
  Group,
  MultiSelect,
  NumberInput,
  SegmentedControl,
  Select,
  Skeleton,
  Stack,
  Switch,
  Text,
  Textarea,
  TextInput,
} from '@mantine/core'
import { useForm } from '@mantine/form'
import { modals } from '@mantine/modals'
import { notifications } from '@mantine/notifications'
import { IconEdit, IconPlus, IconTrash } from '@tabler/icons-react'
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
  type Category,
  type Payee,
  type Tag,
  type Template,
  type TransactionType,
} from '@/lib/pocketbase'
import {
  useAccounts,
  useCategories,
  useCreateTemplate,
  useDeleteTemplate,
  usePayees,
  useTags,
  useTemplates,
  useUpdateTemplate,
} from '@/lib/queries'
import { getErrorMessage } from './constants'

function TemplateFormModal({
  editing,
  favCurrencies,
  accounts,
  categories,
  payees,
  tags,
  onClose,
}: {
  editing: Template | null
  favCurrencies: string[]
  accounts: Account[]
  categories: Category[]
  payees: Payee[]
  tags: Tag[]
  onClose: () => void
}) {
  const createTemplate = useCreateTemplate()
  const updateTemplate = useUpdateTemplate()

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
      name: editing?.name ?? '',
      type: editing?.type ?? 'expense',
      transactionName: editing?.transactionName || '',
      transactionDescription: editing?.transactionDescription || '',
      currency: initialCurrency,
      amountMajor: editing ? fromMinorUnits(editing.amount, initialCurrency) : 0,
      accountId: editing?.accountId || '',
      categoryId: editing?.categoryId || '',
      payeeId: editing?.payeeId || '',
      tagIds: editing?.tagIds ?? [],
      weight: editing ? editing.weight : 0,
      enabled: editing ? editing.enabled : true,
    },
    validate: {
      name: (val) => (!val.trim() ? '請輸入範本名稱' : null),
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
      onClose()
    } catch (err) {
      notifications.show({ message: getErrorMessage(err), color: 'red' })
    }
  }

  return (
    <ModalFormLayout
      onSubmit={form.onSubmit(handleSubmit)}
      onCancel={onClose}
      loading={createTemplate.isPending || updateTemplate.isPending}
    >
      <TextInput
        label="範本名稱"
        required
        {...form.getInputProps('name')}
      />
      <SegmentedControl
        value={form.values.type}
        onChange={(val) => form.setFieldValue('type', val as TransactionType)}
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
    </ModalFormLayout>
  )
}

/**
 * Quick-entry transaction templates management tab.
 */
export function TemplatesTab({ favCurrencies }: { favCurrencies: string[] }) {
  const { data: templates = [], isLoading } = useTemplates()
  const { data: accounts = [] } = useAccounts()
  const { data: categories = [] } = useCategories()
  const { data: payees = [] } = usePayees()
  const { data: tags = [] } = useTags()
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

  const openModal = (editing: Template | null) => {
    const id = modals.open({
      title: editing ? '編輯範本' : '新增範本',
      centered: true,
      size: 'md',
      styles: MODAL_FORM_STYLES,
      children: (
        <TemplateFormModal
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

  const handleDelete = (tpl: Template) => {
    openConfirmDeleteModal({
      title: '刪除範本',
      message: `確定要刪除範本「${tpl.name}」嗎？`,
      onConfirm: async () => {
        try {
          await deleteTemplate.mutateAsync(tpl.id)
          notifications.show({ message: '已刪除範本', color: 'teal' })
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
          共 {sortedTemplates.length} 個範本
        </Text>
        <Button
          size="xs"
          leftSection={<IconPlus size={14} />}
          onClick={() => openModal(null)}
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
                      onClick={() => openModal(tpl)}
                      aria-label="編輯範本"
                    >
                      <IconEdit size={16} />
                    </ActionIcon>
                    <ActionIcon
                      variant="subtle"
                      color="red"
                      onClick={() => handleDelete(tpl)}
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
    </Stack>
  )
}
