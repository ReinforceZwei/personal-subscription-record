import {
  ActionIcon,
  Badge,
  Box,
  Button,
  Card,
  Group,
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
import type { Payee } from '@/lib/pocketbase'
import {
  useCreatePayee,
  useDeletePayee,
  usePayees,
  useUpdatePayee,
} from '@/lib/queries'
import { getErrorMessage } from './constants'

function PayeeFormModal({
  editing,
  onClose,
}: {
  editing: Payee | null
  onClose: () => void
}) {
  const createPayee = useCreatePayee()
  const updatePayee = useUpdatePayee()

  const form = useForm({
    initialValues: {
      name: editing?.name ?? '',
      description: editing?.description || '',
      enabled: editing ? editing.enabled : true,
    },
    validate: {
      name: (val) => (!val.trim() ? '請輸入收款人名稱' : null),
    },
  })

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
      onClose()
    } catch (err) {
      notifications.show({ message: getErrorMessage(err), color: 'red' })
    }
  }

  return (
    <ModalFormLayout
      onSubmit={form.onSubmit(handleSubmit)}
      onCancel={onClose}
      loading={createPayee.isPending || updatePayee.isPending}
    >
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
    </ModalFormLayout>
  )
}

/**
 * Payees management tab: list, create, edit, and delete payees.
 */
export function PayeesTab() {
  const { data: payees = [], isLoading } = usePayees()
  const deletePayee = useDeletePayee()

  const openModal = (editing: Payee | null) => {
    const id = modals.open({
      title: editing ? '編輯收款人' : '新增收款人',
      centered: true,
      styles: MODAL_FORM_STYLES,
      children: (
        <PayeeFormModal editing={editing} onClose={() => modals.close(id)} />
      ),
    })
  }

  const handleDelete = (payee: Payee) => {
    openConfirmDeleteModal({
      title: '刪除收款人',
      message: `確定要刪除收款人「${payee.name}」嗎？`,
      onConfirm: async () => {
        try {
          await deletePayee.mutateAsync(payee.id)
          notifications.show({ message: '已刪除收款人', color: 'teal' })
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
          共 {payees.length} 個收款人
        </Text>
        <Button
          size="xs"
          leftSection={<IconPlus size={14} />}
          onClick={() => openModal(null)}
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
                    onClick={() => openModal(payee)}
                    aria-label="編輯收款人"
                  >
                    <IconEdit size={16} />
                  </ActionIcon>
                  <ActionIcon
                    variant="subtle"
                    color="red"
                    onClick={() => handleDelete(payee)}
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
    </Stack>
  )
}
