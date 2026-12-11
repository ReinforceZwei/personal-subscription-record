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
import { notifications } from '@mantine/notifications'
import { IconEdit, IconPlus, IconTrash } from '@tabler/icons-react'
import { ConfirmDeleteModal } from '@/components/ConfirmDeleteModal'
import { orderCurrencies } from '@/lib/currencies'
import {
  formatCurrency,
  fromMinorUnits,
  getCurrencyExponent,
  toMinorUnits,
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

/**
 * Quick-entry transaction templates management tab.
 */
export function TemplatesTab({ favCurrencies }: { favCurrencies: string[] }) {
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

      <ConfirmDeleteModal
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
