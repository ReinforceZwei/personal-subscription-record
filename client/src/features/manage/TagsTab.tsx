import { useState } from 'react'
import {
  ActionIcon,
  Badge,
  Button,
  Card,
  ColorInput,
  ColorSwatch,
  Group,
  Modal,
  Skeleton,
  Stack,
  Switch,
  Text,
  TextInput,
} from '@mantine/core'
import { useForm } from '@mantine/form'
import { notifications } from '@mantine/notifications'
import { IconEdit, IconPlus, IconTrash } from '@tabler/icons-react'
import { ConfirmDeleteModal } from '@/components/ConfirmDeleteModal'
import type { Tag } from '@/lib/pocketbase'
import {
  useCreateTag,
  useDeleteTag,
  useTags,
  useUpdateTag,
} from '@/lib/queries'
import { COLOR_SWATCHES, getErrorMessage } from './constants'

/**
 * Tags management tab: list, create, edit, and delete tags.
 */
export function TagsTab() {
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

      <ConfirmDeleteModal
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
