import { createFileRoute, redirect, useRouter } from '@tanstack/react-router'
import {
  Box,
  Button,
  Center,
  Divider,
  Paper,
  PasswordInput,
  Stack,
  Text,
  TextInput,
  Title,
} from '@mantine/core'
import { useForm } from '@mantine/form'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { pb } from '@/lib/pocketbase'

const loginSearchSchema = (
  search: Record<string, unknown>,
): { redirect?: string } => ({
  redirect: typeof search.redirect === 'string' ? search.redirect : undefined,
})

export const Route = createFileRoute('/login')({
  validateSearch: loginSearchSchema,
  beforeLoad: () => {
    if (pb.authStore.isValid) {
      throw redirect({ to: '/' })
    }
  },
  component: LoginPage,
})

function LoginPage() {
  const router = useRouter()
  const { redirect: redirectTo } = Route.useSearch()
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [oauthLoading, setOauthLoading] = useState<string | null>(null)

  const { data: authMethods } = useQuery({
    queryKey: ['auth-methods'],
    queryFn: () => pb.collection('users').listAuthMethods(),
  })

  const form = useForm({
    initialValues: { email: '', password: '' },
    validate: {
      email: (v) => (v.trim().length > 0 ? null : '請輸入電子郵件或使用者名稱'),
      password: (v) => (v.length > 0 ? null : '請輸入密碼'),
    },
  })

  const handleSubmit = async (values: { email: string; password: string }) => {
    setError(null)
    setLoading(true)
    try {
      await pb
        .collection('users')
        .authWithPassword(values.email.trim(), values.password)
      await router.navigate({ to: redirectTo ?? '/' })
    } catch {
      setError('電子郵件／使用者名稱或密碼錯誤。')
    } finally {
      setLoading(false)
    }
  }

  const handleOAuth2 = async (providerName: string) => {
    setError(null)
    setOauthLoading(providerName)
    try {
      await pb.collection('users').authWithOAuth2({ provider: providerName })
      await router.navigate({ to: redirectTo ?? '/' })
    } catch {
      setError('第三方登入失敗，請稍後再試。')
    } finally {
      setOauthLoading(null)
    }
  }

  const oauthProviders = authMethods?.oauth2?.enabled
    ? authMethods.oauth2.providers
    : []

  return (
    <Center h="100vh" px="md">
      <Box w="100%" maw={400}>
        <Paper withBorder shadow="md" p="xl" radius="md">
          <Title order={2} ta="center" mb="xs">
            SSRS 記帳
          </Title>
          <Text c="dimmed" size="sm" ta="center" mb="lg">
            登入帳號以繼續
          </Text>

          <form onSubmit={form.onSubmit(handleSubmit)}>
            <TextInput
              label="使用者名稱或電子郵件"
              placeholder="you@example.com"
              required
              {...form.getInputProps('email')}
            />
            <PasswordInput
              label="密碼"
              placeholder="密碼"
              required
              mt="md"
              {...form.getInputProps('password')}
            />

            {error && (
              <Text c="red" size="sm" mt="sm">
                {error}
              </Text>
            )}

            <Button type="submit" fullWidth mt="xl" loading={loading}>
              登入
            </Button>
          </form>

          {oauthProviders.length > 0 && (
            <>
              <Divider label="或使用第三方登入" labelPosition="center" my="lg" />
              <Stack gap="sm">
                {oauthProviders.map((provider) => (
                  <Button
                    key={provider.name}
                    variant="default"
                    fullWidth
                    loading={oauthLoading === provider.name}
                    onClick={() => handleOAuth2(provider.name)}
                  >
                    使用 {provider.displayName || provider.name} 登入
                  </Button>
                ))}
              </Stack>
            </>
          )}
        </Paper>
      </Box>
    </Center>
  )
}
