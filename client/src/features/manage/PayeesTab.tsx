import { useState } from 'react'
import {
  ActionIcon,
  Badge,
  Box,
  Button,
  Card,
  Group,
  Modal,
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
import type { Payee } from '@/lib/pocketbase'
import {
  useCreatePayee,
  useDeletePayee,
  usePayees,
  useUpdatePayee,
} from '@/lib/queries'
import { getErrorMessage } from './constants'

/**
 * Payees management tab: list, create, edit, and delete payees.
 */
export function PayeesTab() {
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

      <ConfirmDeleteModal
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
