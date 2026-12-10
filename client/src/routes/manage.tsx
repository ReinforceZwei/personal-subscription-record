import { createFileRoute, redirect } from '@tanstack/react-router'
import { Container, Text, Title } from '@mantine/core'
import { pb } from '@/lib/pocketbase'

export const Route = createFileRoute('/manage')({
  beforeLoad: () => {
    if (!pb.authStore.isValid) {
      throw redirect({ to: '/login' })
    }
  },
  component: ManagePage,
})

function ManagePage() {
  return (
    <Container size="md" py="md">
      <Title order={2}>管理</Title>
      <Text c="dimmed" mt="xs">
        帳戶、分類、標籤、收款方與設定管理頁面（開發中）
      </Text>
    </Container>
  )
}
