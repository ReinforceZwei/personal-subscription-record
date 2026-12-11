import {
  ActionIcon,
  Badge,
  Button,
  Card,
  ColorInput,
  ColorSwatch,
  Group,
  Skeleton,
  Stack,
  Switch,
  Text,
  TextInput,
} from '@mantine/core'
import { useForm } from '@mantine/form'
import { modals } from '@mantine/modals'
import { notifications } from '@mantine/notifications'
import { IconEdit, IconPlus, IconTrash } from '@tabler/icons-react'
import { openConfirmDeleteModal } from '@/components/ConfirmDeleteModal'
import { ModalFormLayout } from '@/components/ModalFormLayout'
import { MODAL_FORM_STYLES } from '@/components/modalStyles'
import type { Tag } from '@/lib/pocketbase'
import {
  useCreateTag,
  useDeleteTag,
  useTags,
  useUpdateTag,
} from '@/lib/queries'
import { COLOR_SWATCHES, getErrorMessage } from './constants'

function TagFormModal({
  editing,
  onClose,
}: {
  editing: Tag | null
  onClose: () => void
}) {
  const createTag = useCreateTag()
  const updateTag = useUpdateTag()

  const form = useForm({
    initialValues: {
      name: editing?.name ?? '',
      color: editing?.color || '#7950f2',
      enabled: editing ? editing.enabled : true,
    },
    validate: {
      name: (val) => (!val.trim() ? '請輸入標籤名稱' : null),
    },
  })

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
      onClose()
    } catch (err) {
      notifications.show({ message: getErrorMessage(err), color: 'red' })
    }
  }

  return (
    <ModalFormLayout
      onSubmit={form.onSubmit(handleSubmit)}
      onCancel={onClose}
      loading={createTag.isPending || updateTag.isPending}
    >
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
    </ModalFormLayout>
  )
}

/**
 * Tags management tab: list, create, edit, and delete tags.
 */
export function TagsTab() {
  const { data: tags = [], isLoading } = useTags()
  const deleteTag = useDeleteTag()

  const openModal = (editing: Tag | null) => {
    const id = modals.open({
      title: editing ? '編輯標籤' : '新增標籤',
      centered: true,
      styles: MODAL_FORM_STYLES,
      children: (
        <TagFormModal editing={editing} onClose={() => modals.close(id)} />
      ),
    })
  }

  const handleDelete = (tag: Tag) => {
    openConfirmDeleteModal({
      title: '刪除標籤',
      message: `確定要刪除標籤「${tag.name}」嗎？`,
      onConfirm: async () => {
        try {
          await deleteTag.mutateAsync(tag.id)
          notifications.show({ message: '已刪除標籤', color: 'teal' })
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
          共 {tags.length} 個標籤
        </Text>
        <Button
          size="xs"
          leftSection={<IconPlus size={14} />}
          onClick={() => openModal(null)}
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
                    onClick={() => openModal(tag)}
                    aria-label="編輯標籤"
                  >
                    <IconEdit size={16} />
                  </ActionIcon>
                  <ActionIcon
                    variant="subtle"
                    color="red"
                    onClick={() => handleDelete(tag)}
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
    </Stack>
  )
}
