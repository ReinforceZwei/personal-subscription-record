import { useMemo, useState } from 'react'
import {
  ActionIcon,
  Badge,
  Box,
  Button,
  Card,
  ColorInput,
  ColorSwatch,
  Group,
  Modal,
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
import type { Account } from '@/lib/pocketbase'
import {
  useAccounts,
  useCreateAccount,
  useDeleteAccount,
  useUpdateAccount,
} from '@/lib/queries'
import { COLOR_SWATCHES, getErrorMessage } from './constants'

/**
 * Accounts management tab: list, create, edit, and delete accounts.
 */
export function AccountsTab({ favCurrencies }: { favCurrencies: string[] }) {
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

      <ConfirmDeleteModal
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
