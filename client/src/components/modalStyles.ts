export const MODAL_FORM_STYLES = {
  content: {
    display: 'flex',
    flexDirection: 'column' as const,
    overflow: 'hidden',
    maxHeight: '90dvh',
  },
  header: {
    flexShrink: 0,
    borderBottom: '1px solid var(--mantine-color-default-border)',
  },
  body: {
    display: 'flex',
    flexDirection: 'column' as const,
    flex: 1,
    minHeight: 0,
    overflow: 'hidden',
    padding: 0,
  },
}
