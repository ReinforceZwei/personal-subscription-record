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
import type { Account } from '@/lib/pocketbase'
import {
  useAccounts,
  useCreateAccount,
  useDeleteAccount,
  useUpdateAccount,
} from '@/lib/queries'
import { COLOR_SWATCHES, getErrorMessage } from './constants'

function AccountFormModal({
  editing,
  favCurrencies,
  onClose,
}: {
  editing: Account | null
  favCurrencies: string[]
  onClose: () => void
}) {
  const createAccount = useCreateAccount()
  const updateAccount = useUpdateAccount()

  const currencyOptions = useMemo(
    () =>
      orderCurrencies(favCurrencies).map((c) => ({
        value: c.code,
        label: c.name,
      })),
    [favCurrencies],
  )

  const form = useForm({
    initialValues: {
      name: editing?.name ?? '',
      currency: editing?.currency || favCurrencies[0] || 'HKD',
      description: editing?.description || '',
      color: editing?.color || '#228be6',
      icon: editing?.icon || '',
      enabled: editing ? editing.enabled : true,
    },
    validate: {
      name: (val) => (!val.trim() ? '請輸入帳戶名稱' : null),
    },
  })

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
      onClose()
    } catch (err) {
      notifications.show({ message: getErrorMessage(err), color: 'red' })
    }
  }

  return (
    <ModalFormLayout
      onSubmit={form.onSubmit(handleSubmit)}
      onCancel={onClose}
      loading={createAccount.isPending || updateAccount.isPending}
    >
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
    </ModalFormLayout>
  )
}

/**
 * Accounts management tab: list, create, edit, and delete accounts.
 */
export function AccountsTab({ favCurrencies }: { favCurrencies: string[] }) {
  const { data: accounts = [], isLoading } = useAccounts()
  const deleteAccount = useDeleteAccount()

  const openModal = (editing: Account | null) => {
    const id = modals.open({
      title: editing ? '編輯帳戶' : '新增帳戶',
      centered: true,
      styles: MODAL_FORM_STYLES,
      children: (
        <AccountFormModal
          editing={editing}
          favCurrencies={favCurrencies}
          onClose={() => modals.close(id)}
        />
      ),
    })
  }

  const handleDelete = (acc: Account) => {
    openConfirmDeleteModal({
      title: '刪除帳戶',
      message: `確定要刪除帳戶「${acc.name}」嗎？`,
      onConfirm: async () => {
        try {
          await deleteAccount.mutateAsync(acc.id)
          notifications.show({ message: '已刪除帳戶', color: 'teal' })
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
          共 {accounts.length} 個帳戶
        </Text>
        <Button
          size="xs"
          leftSection={<IconPlus size={14} />}
          onClick={() => openModal(null)}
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
                    onClick={() => openModal(acc)}
                    aria-label="編輯帳戶"
                  >
                    <IconEdit size={16} />
                  </ActionIcon>
                  <ActionIcon
                    variant="subtle"
                    color="red"
                    onClick={() => handleDelete(acc)}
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
    </Stack>
  )
}
