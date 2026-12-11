import {
  ActionIcon,
  Anchor,
  Badge,
  Group,
  Image,
  Paper,
  Stack,
  Text,
  Tooltip,
} from '@mantine/core'
import {
  IconArrowBackUp,
  IconExternalLink,
  IconFileText,
  IconTrash,
} from '@tabler/icons-react'
import { isImageFile } from '@/lib/files'
import { pb, type Transaction } from '@/lib/pocketbase'

export interface ExistingAttachmentsListProps {
  transaction: Transaction
  removedAttachments: string[]
  onToggleRemove: (filename: string) => void
}

/**
 * List of existing transaction attachments with preview and mark-for-removal toggles.
 */
export function ExistingAttachmentsList({
  transaction,
  removedAttachments,
  onToggleRemove,
}: ExistingAttachmentsListProps) {
  const existingAttachments = transaction.attachments ?? []
  if (existingAttachments.length === 0) return null

  return (
    <Stack gap={6}>
      <Text size="sm" fw={500}>
        現有附件
      </Text>
      {existingAttachments.map((filename) => {
        const isRemoved = removedAttachments.includes(filename)
        const fileUrl = pb.files.getURL(transaction, filename)
        return (
          <Paper
            key={filename}
            withBorder
            p="xs"
            radius="sm"
            style={{ opacity: isRemoved ? 0.5 : 1 }}
          >
            <Group justify="space-between" wrap="nowrap" gap="xs">
              <Group gap="xs" wrap="nowrap" style={{ minWidth: 0 }}>
                {isImageFile(filename) ? (
                  <Image
                    src={fileUrl}
                    alt={filename}
                    w={36}
                    h={36}
                    radius="xs"
                    fit="cover"
                  />
                ) : (
                  <IconFileText size={20} />
                )}
                <Anchor
                  href={fileUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  size="xs"
                  truncate
                  td={isRemoved ? 'line-through' : undefined}
                >
                  {filename}{' '}
                  <IconExternalLink
                    size={12}
                    style={{ verticalAlign: 'middle' }}
                  />
                </Anchor>
              </Group>
              <Group gap={4}>
                {isRemoved && (
                  <Badge size="xs" color="red" variant="light">
                    將移除
                  </Badge>
                )}
                <Tooltip label={isRemoved ? '復原附件' : '移除附件'}>
                  <ActionIcon
                    size="sm"
                    variant="subtle"
                    color={isRemoved ? 'blue' : 'red'}
                    onClick={() => onToggleRemove(filename)}
                    aria-label={isRemoved ? '復原附件' : '移除附件'}
                  >
                    {isRemoved ? (
                      <IconArrowBackUp size={15} />
                    ) : (
                      <IconTrash size={15} />
                    )}
                  </ActionIcon>
                </Tooltip>
              </Group>
            </Group>
          </Paper>
        )
      })}
    </Stack>
  )
}
