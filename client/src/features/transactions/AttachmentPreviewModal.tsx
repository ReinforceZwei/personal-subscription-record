import {
  Anchor,
  Button,
  Divider,
  Group,
  Image,
  Modal,
  Paper,
  Stack,
  Text,
} from '@mantine/core'
import { IconExternalLink, IconFileText } from '@tabler/icons-react'
import { pb, type Transaction } from '@/lib/pocketbase'

function isImageFile(filename: string): boolean {
  return /\.(jpe?g|png|webp|gif)$/i.test(filename)
}

export interface AttachmentPreviewModalProps {
  transaction: Transaction | null
  onClose: () => void
}

/**
 * Modal for previewing image and file attachments on a transaction.
 */
export function AttachmentPreviewModal({
  transaction,
  onClose,
}: AttachmentPreviewModalProps) {
  return (
    <Modal
      opened={transaction !== null}
      onClose={onClose}
      title={`附件預覽${transaction?.name ? `：${transaction.name}` : ''}`}
      size="lg"
      centered
    >
      {transaction && (
        <Stack gap="md">
          {(transaction.attachments ?? []).map((filename, idx) => {
            const url = pb.files.getURL(transaction, filename)
            return (
              <Stack key={filename} gap="xs">
                {idx > 0 && <Divider />}
                <Group justify="space-between" align="center">
                  <Text size="sm" fw={500} truncate>
                    {filename}
                  </Text>
                  <Anchor
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    size="xs"
                  >
                    在新分頁開啟{' '}
                    <IconExternalLink
                      size={12}
                      style={{ verticalAlign: 'middle' }}
                    />
                  </Anchor>
                </Group>
                {isImageFile(filename) ? (
                  <Image
                    src={url}
                    alt={filename}
                    radius="md"
                    mah={420}
                    fit="contain"
                  />
                ) : (
                  <Paper withBorder p="md" radius="md" ta="center">
                    <Stack align="center" gap="xs">
                      <IconFileText size={32} />
                      <Button
                        component="a"
                        href={url}
                        target="_blank"
                        rel="noopener noreferrer"
                        variant="light"
                        size="xs"
                        leftSection={<IconExternalLink size={14} />}
                      >
                        開啟 PDF / 檔案
                      </Button>
                    </Stack>
                  </Paper>
                )}
              </Stack>
            )
          })}
        </Stack>
      )}
    </Modal>
  )
}
