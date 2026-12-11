import { Stack, Text } from '@mantine/core'
import { modals } from '@mantine/modals'

export interface ConfirmDeleteModalOptions {
  title: string
  message: string
  warning?: string
  onConfirm: () => Promise<void> | void
}

/**
 * Opens a shared confirmation modal for destructive delete actions.
 */
export function openConfirmDeleteModal({
  title,
  message,
  warning,
  onConfirm,
}: ConfirmDeleteModalOptions) {
  modals.openConfirmModal({
    title,
    centered: true,
    size: 'sm',
    children: (
      <Stack gap="xs">
        <Text size="sm">{message}</Text>
        {warning && (
          <Text size="xs" c="orange">
            {warning}
          </Text>
        )}
      </Stack>
    ),
    labels: { confirm: '確認刪除', cancel: '取消' },
    confirmProps: { color: 'red' },
    onConfirm: () => {
      void onConfirm()
    },
  })
}
