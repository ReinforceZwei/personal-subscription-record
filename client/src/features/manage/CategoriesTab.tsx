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
  NumberInput,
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
import {
  IconArrowDown,
  IconArrowUp,
  IconEdit,
  IconPlus,
  IconTrash,
} from '@tabler/icons-react'
import { openConfirmDeleteModal } from '@/components/ConfirmDeleteModal'
import { ModalFormLayout } from '@/components/ModalFormLayout'
import { MODAL_FORM_STYLES } from '@/components/modalStyles'
import type { Account, Category } from '@/lib/pocketbase'
import {
  useAccounts,
  useCategories,
  useCreateCategory,
  useDeleteCategory,
  useUpdateCategory,
} from '@/lib/queries'
import { COLOR_SWATCHES, getErrorMessage } from './constants'

function CategoryFormModal({
  editing,
  defaultWeight,
  accounts,
  onClose,
}: {
  editing: Category | null
  defaultWeight: number
  accounts: Account[]
  onClose: () => void
}) {
  const createCategory = useCreateCategory()
  const updateCategory = useUpdateCategory()

  const accountOptions = useMemo(
    () =>
      accounts.map((a) => ({
        value: a.id,
        label: `${a.name} (${a.currency})`,
      })),
    [accounts],
  )

  const form = useForm<{
    name: string
    description: string
    color: string
    icon: string
    weight: number | string
    defaultAccountId: string
    enabled: boolean
  }>({
    initialValues: {
      name: editing?.name ?? '',
      description: editing?.description || '',
      color: editing?.color || '#12b886',
      icon: editing?.icon || '',
      weight: editing ? editing.weight : defaultWeight,
      defaultAccountId: editing?.defaultAccountId || '',
      enabled: editing ? editing.enabled : true,
    },
    validate: {
      name: (val) => (!val.trim() ? '請輸入分類名稱' : null),
    },
  })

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
        defaultAccountId: values.defaultAccountId,
        enabled: values.enabled,
      }
      if (editing) {
        await updateCategory.mutateAsync({ id: editing.id, input })
        notifications.show({ message: '已更新分類', color: 'teal' })
      } else {
        await createCategory.mutateAsync(input)
        notifications.show({ message: '已新增分類', color: 'teal' })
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
      loading={createCategory.isPending || updateCategory.isPending}
    >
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
      <Select
        label="預設帳戶（選填）"
        placeholder="不指定"
        searchable
        clearable
        data={accountOptions}
        value={form.values.defaultAccountId || null}
        onChange={(val) => form.setFieldValue('defaultAccountId', val ?? '')}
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
    </ModalFormLayout>
  )
}

/**
 * Categories management tab with weight-based ordering.
 */
export function CategoriesTab() {
  const { data: categories = [], isLoading } = useCategories()
  const { data: accounts = [] } = useAccounts()
  const updateCategory = useUpdateCategory()
  const deleteCategory = useDeleteCategory()

  const accountMap = useMemo(
    () => Object.fromEntries(accounts.map((a) => [a.id, a])),
    [accounts],
  )

  const sortedCategories = useMemo(
    () =>
      [...categories].sort(
        (a, b) => a.weight - b.weight || a.name.localeCompare(b.name),
      ),
    [categories],
  )

  const openModal = (editing: Category | null) => {
    const maxWeight =
      sortedCategories.length > 0
        ? Math.max(...sortedCategories.map((c) => c.weight)) + 10
        : 0
    const id = modals.open({
      title: editing ? '編輯分類' : '新增分類',
      centered: true,
      styles: MODAL_FORM_STYLES,
      children: (
        <CategoryFormModal
          editing={editing}
          defaultWeight={maxWeight}
          accounts={accounts}
          onClose={() => modals.close(id)}
        />
      ),
    })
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

  const handleDelete = (cat: Category) => {
    openConfirmDeleteModal({
      title: '刪除分類',
      message: `確定要刪除分類「${cat.name}」嗎？`,
      onConfirm: async () => {
        try {
          await deleteCategory.mutateAsync(cat.id)
          notifications.show({ message: '已刪除分類', color: 'teal' })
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
          共 {sortedCategories.length} 個分類（依權重排序）
        </Text>
        <Button
          size="xs"
          leftSection={<IconPlus size={14} />}
          onClick={() => openModal(null)}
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
          {sortedCategories.map((cat, idx) => {
            const defaultAcc = cat.defaultAccountId
              ? accountMap[cat.defaultAccountId]
              : undefined
            return (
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
                        {defaultAcc && (
                          <Badge size="xs" variant="light">
                            預設：{defaultAcc.name}
                          </Badge>
                        )}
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
                      onClick={() => openModal(cat)}
                      aria-label="編輯分類"
                    >
                      <IconEdit size={16} />
                    </ActionIcon>
                    <ActionIcon
                      variant="subtle"
                      color="red"
                      onClick={() => handleDelete(cat)}
                      aria-label="刪除分類"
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
