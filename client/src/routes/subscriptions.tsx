import { createFileRoute, redirect } from '@tanstack/react-router'
import { Container, Text, Title } from '@mantine/core'
import { pb } from '@/lib/pocketbase'

export const Route = createFileRoute('/subscriptions')({
  beforeLoad: () => {
    if (!pb.authStore.isValid) {
      throw redirect({ to: '/login' })
    }
  },
  component: SubscriptionsPage,
})

function SubscriptionsPage() {
  return (
    <Container size="md" py="md">
      <Title order={2}>訂閱</Title>
      <Text c="dimmed" mt="xs">
        訂閱與週期排程頁面（開發中）
      </Text>
    </Container>
  )
}
