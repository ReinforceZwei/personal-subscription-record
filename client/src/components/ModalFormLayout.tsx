import type { FormEventHandler, ReactNode } from 'react'
import { Button, Group, ScrollArea, Stack } from '@mantine/core'

export interface ModalFormLayoutProps {
  onSubmit: FormEventHandler<HTMLFormElement>
  onCancel: () => void
  loading?: boolean
  submitLabel?: string
  cancelLabel?: string
  submitColor?: string
  submitLeftSection?: ReactNode
  header?: ReactNode
  children: ReactNode
}

/**
 * Shared modal form layout with scrollable body and sticky bottom action bar.
 */
export function ModalFormLayout({
  onSubmit,
  onCancel,
  loading = false,
  submitLabel = '儲存',
  cancelLabel = '取消',
  submitColor,
  submitLeftSection,
  header,
  children,
}: ModalFormLayoutProps) {
  return (
    <form
      onSubmit={onSubmit}
      style={{
        display: 'flex',
        flexDirection: 'column',
        flex: 1,
        minHeight: 0,
      }}
    >
      {header}
      <ScrollArea.Autosize
        style={{ flex: 1, minHeight: 0 }}
        type="auto"
        scrollbarSize={6}
        offsetScrollbars
      >
        <Stack gap="sm" px="md" py="sm">
          {children}
        </Stack>
      </ScrollArea.Autosize>
      <Group
        justify="flex-end"
        px="md"
        py="sm"
        style={{
          flexShrink: 0,
          borderTop: '1px solid var(--mantine-color-default-border)',
        }}
      >
        <Button variant="default" onClick={onCancel} disabled={loading}>
          {cancelLabel}
        </Button>
        <Button
          type="submit"
          color={submitColor}
          leftSection={submitLeftSection}
          loading={loading}
        >
          {submitLabel}
        </Button>
      </Group>
    </form>
  )
}
