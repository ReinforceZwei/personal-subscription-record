import { createFileRoute, redirect } from '@tanstack/react-router'
import { Container, Text, Title } from '@mantine/core'
import { pb } from '@/lib/pocketbase'

export const Route = createFileRoute('/')({
  beforeLoad: () => {
    if (!pb.authStore.isValid) {
      throw redirect({ to: '/login' })
    }
  },
  component: QuickAddPage,
})

function QuickAddPage() {
  return (
    <Container size="md" py="md">
      <Title order={2}>記帳</Title>
      <Text c="dimmed" mt="xs">
        快速記帳頁面（開發中）
      </Text>
    </Container>
  )
}
