import '@mantine/core/styles.css'
import '@mantine/dates/styles.css'
import '@mantine/notifications/styles.css'
import '@mantine/charts/styles.css'

import {
  createRootRoute,
  Link,
  Outlet,
  useRouter,
  useRouterState,
} from '@tanstack/react-router'
import {
  ActionIcon,
  AppShell,
  Box,
  Button,
  Group,
  MantineProvider,
  NavLink,
  Stack,
  Text,
  UnstyledButton,
  localStorageColorSchemeManager,
} from '@mantine/core'
import { DatesProvider } from '@mantine/dates'
import { Notifications } from '@mantine/notifications'
import { QueryClientProvider } from '@tanstack/react-query'
import {
  IconCalendarRepeat,
  IconChartBar,
  IconList,
  IconLogout,
  IconPencilPlus,
  IconSettings,
} from '@tabler/icons-react'
import dayjs from 'dayjs'
import 'dayjs/locale/zh-tw'
import { theme } from '@/theme'
import { queryClient } from '@/lib/queryClient'
import { pb } from '@/lib/pocketbase'

const colorSchemeManager = localStorageColorSchemeManager({
  key: 'ssrs-color-scheme',
})
dayjs.locale('zh-tw')

const NAV_ITEMS = [
  { to: '/', label: '記帳', icon: IconPencilPlus },
  { to: '/transactions', label: '明細', icon: IconList },
  { to: '/subscriptions', label: '訂閱', icon: IconCalendarRepeat },
  { to: '/analytics', label: '統計', icon: IconChartBar },
  { to: '/manage', label: '管理', icon: IconSettings },
] as const

export const Route = createRootRoute({
  component: RootLayout,
})

function RootLayout() {
  const router = useRouter()
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  const isLoginPage = pathname === '/login'

  const handleLogout = async () => {
    pb.authStore.clear()
    queryClient.clear()
    await router.navigate({ to: '/login' })
  }

  return (
    <QueryClientProvider client={queryClient}>
      <MantineProvider colorSchemeManager={colorSchemeManager} theme={theme}>
        <DatesProvider settings={{ locale: 'zh-TW', firstDayOfWeek: 0 }}>
          <Notifications position="top-right" />
          {isLoginPage ? (
            <Outlet />
          ) : (
            <AppShell
              header={{ height: 52 }}
              navbar={{
                width: 220,
                breakpoint: 'sm',
                collapsed: { mobile: true },
              }}
              footer={{ height: 64 }}
              padding="md"
            >
              <AppShell.Header>
                <Group h="100%" px="md" justify="space-between">
                  <Text fw={700} size="lg">
                    SSRS 記帳
                  </Text>
                  <ActionIcon
                    variant="subtle"
                    color="gray"
                    onClick={handleLogout}
                    aria-label="登出"
                    hiddenFrom="sm"
                  >
                    <IconLogout size={20} />
                  </ActionIcon>
                </Group>
              </AppShell.Header>

              <AppShell.Navbar p="sm">
                <Stack justify="space-between" h="100%">
                  <Stack gap={4}>
                    {NAV_ITEMS.map((item) => {
                      const Icon = item.icon
                      const active = pathname === item.to
                      return (
                        <NavLink
                          key={item.to}
                          component={Link}
                          to={item.to}
                          label={item.label}
                          leftSection={<Icon size={20} stroke={1.75} />}
                          active={active}
                        />
                      )
                    })}
                  </Stack>
                  <Button
                    variant="subtle"
                    color="gray"
                    leftSection={<IconLogout size={18} />}
                    onClick={handleLogout}
                    justify="flex-start"
                  >
                    登出
                  </Button>
                </Stack>
              </AppShell.Navbar>

              <AppShell.Main pb={{ base: 80, sm: 'md' }}>
                <Outlet />
              </AppShell.Main>

              <AppShell.Footer hiddenFrom="sm">
                <Group grow h="100%" gap={0}>
                  {NAV_ITEMS.map((item) => {
                    const Icon = item.icon
                    const active = pathname === item.to
                    return (
                      <UnstyledButton
                        key={item.to}
                        component={Link}
                        to={item.to}
                        style={{
                          height: '100%',
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: 2,
                        }}
                      >
                        <Box
                          c={active ? 'var(--mantine-color-blue-filled)' : 'dimmed'}
                          style={{ display: 'flex', alignItems: 'center' }}
                        >
                          <Icon size={22} stroke={1.75} />
                        </Box>
                        <Text
                          size="xs"
                          fw={active ? 600 : 400}
                          c={active ? 'blue' : 'dimmed'}
                        >
                          {item.label}
                        </Text>
                      </UnstyledButton>
                    )
                  })}
                </Group>
              </AppShell.Footer>
            </AppShell>
          )}
        </DatesProvider>
      </MantineProvider>
    </QueryClientProvider>
  )
}
