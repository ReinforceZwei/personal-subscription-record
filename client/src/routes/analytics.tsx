import { createFileRoute, redirect } from '@tanstack/react-router'
import { Container, Text, Title } from '@mantine/core'
import { pb } from '@/lib/pocketbase'

export const Route = createFileRoute('/analytics')({
  beforeLoad: () => {
    if (!pb.authStore.isValid) {
      throw redirect({ to: '/login' })
    }
  },
  component: AnalyticsPage,
})

function AnalyticsPage() {
  return (
    <Container size="md" py="md">
      <Title order={2}>統計</Title>
      <Text c="dimmed" mt="xs">
        統計圖表與預算分析頁面（開發中）
      </Text>
    </Container>
  )
}
