import { createFileRoute, redirect } from '@tanstack/react-router'
import { Container, Text, Title } from '@mantine/core'
import { pb } from '@/lib/pocketbase'

export const Route = createFileRoute('/transactions')({
  beforeLoad: () => {
    if (!pb.authStore.isValid) {
      throw redirect({ to: '/login' })
    }
  },
  component: TransactionsPage,
})

function TransactionsPage() {
  return (
    <Container size="md" py="md">
      <Title order={2}>明細</Title>
      <Text c="dimmed" mt="xs">
        交易明細頁面（開發中）
      </Text>
    </Container>
  )
}
