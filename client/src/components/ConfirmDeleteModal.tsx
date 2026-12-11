import { Button, Group, Modal, Stack, Text } from '@mantine/core'

export interface ConfirmDeleteModalProps {
  opened: boolean
  title: string
  message: string
  loading: boolean
  onClose: () => void
  onConfirm: () => Promise<void> | void
}

/**
 * Shared confirmation modal for destructive delete actions.
 */
export function ConfirmDeleteModal({
  opened,
  title,
  message,
  loading,
  onClose,
  onConfirm,
}: ConfirmDeleteModalProps) {
  return (
    <Modal opened={opened} onClose={onClose} title={title} centered size="sm">
      <Stack gap="md">
        <Text size="sm">{message}</Text>
        <Group justify="flex-end" gap="sm">
          <Button variant="default" onClick={onClose} disabled={loading}>
            取消
          </Button>
          <Button color="red" loading={loading} onClick={() => void onConfirm()}>
            確認刪除
          </Button>
        </Group>
      </Stack>
    </Modal>
  )
}
