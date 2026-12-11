import { useMemo, useState } from 'react'
import { useRouter } from '@tanstack/react-router'
import {
  Button,
  Divider,
  Group,
  MultiSelect,
  Paper,
  SegmentedControl,
  Skeleton,
  Stack,
  Text,
  Title,
  useMantineColorScheme,
} from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { IconLogout } from '@tabler/icons-react'
import { COMMON_CURRENCIES } from '@/lib/currencies'
import { pb, type ColorMode } from '@/lib/pocketbase'
import { queryClient } from '@/lib/queryClient'
import { useUpdateUserSettings, useUserSettings } from '@/lib/queries'
import { getErrorMessage } from './constants'

/**
 * User preferences and account session tab.
 */
export function SettingsTab() {
  const router = useRouter()
  const { setColorScheme } = useMantineColorScheme()
  const { data: userSettings, isLoading } = useUserSettings()
  const updateUserSettings = useUpdateUserSettings()

  const [draftFavCurrencies, setDraftFavCurrencies] = useState<string[] | null>(
    null,
  )

  const colorMode: ColorMode = userSettings?.colorMode ?? 'system'
  const favCurrencies =
    draftFavCurrencies ?? userSettings?.favCurrencies ?? ['HKD', 'USD', 'JPY']

  const currencyOptions = useMemo(
    () =>
      COMMON_CURRENCIES.map((c) => ({
        value: c.code,
        label: c.name,
      })),
    [],
  )

  const handleColorModeChange = async (val: string) => {
    const next = val as ColorMode
    setColorScheme(next === 'system' ? 'auto' : next)
    try {
      await updateUserSettings.mutateAsync({
        id: userSettings?.id,
        colorMode: next,
      })
      notifications.show({ message: '已更新外觀模式', color: 'teal' })
    } catch (err) {
      notifications.show({ message: getErrorMessage(err), color: 'red' })
    }
  }

  const handleSaveFavCurrencies = async () => {
    try {
      await updateUserSettings.mutateAsync({
        id: userSettings?.id,
        favCurrencies,
      })
      setDraftFavCurrencies(null)
      notifications.show({ message: '已儲存常用幣別', color: 'teal' })
    } catch (err) {
      notifications.show({ message: getErrorMessage(err), color: 'red' })
    }
  }

  const handleLogout = async () => {
    pb.authStore.clear()
    queryClient.clear()
    await router.navigate({ to: '/login' })
  }

  if (isLoading) {
    return (
      <Stack gap="md">
        <Skeleton height={120} radius="md" />
        <Skeleton height={140} radius="md" />
      </Stack>
    )
  }

  return (
    <Stack gap="md">
      <Paper withBorder p="md" radius="md">
        <Stack gap="sm">
          <Title order={4}>外觀設定</Title>
          <Text size="sm" c="dimmed">
            選擇介面顯示模式，會同步儲存至您的帳號設定。
          </Text>
          <SegmentedControl
            value={colorMode}
            onChange={(val) => void handleColorModeChange(val)}
            data={[
              { label: '淺色', value: 'light' },
              { label: '深色', value: 'dark' },
              { label: '跟隨系統', value: 'system' },
            ]}
          />
        </Stack>
      </Paper>

      <Paper withBorder p="md" radius="md">
        <Stack gap="sm">
          <Title order={4}>常用幣別</Title>
          <Text size="sm" c="dimmed">
            選取的幣別會優先顯示於記帳、帳戶及篩選下拉選單最上方。
          </Text>
          <MultiSelect
            label="常用幣別順序"
            searchable
            data={currencyOptions}
            value={favCurrencies}
            onChange={setDraftFavCurrencies}
          />
          <Group justify="flex-end">
            <Button
              size="sm"
              loading={updateUserSettings.isPending}
              disabled={draftFavCurrencies === null}
              onClick={() => void handleSaveFavCurrencies()}
            >
              儲存常用幣別
            </Button>
          </Group>
        </Stack>
      </Paper>

      <Paper withBorder p="md" radius="md">
        <Stack gap="sm">
          <Title order={4}>帳號與工作階段</Title>
          {pb.authStore.record?.email && (
            <Text size="sm" c="dimmed">
              目前登入帳號：{String(pb.authStore.record.email)}
            </Text>
          )}
          <Divider />
          <Group justify="flex-start">
            <Button
              color="red"
              variant="light"
              leftSection={<IconLogout size={16} />}
              onClick={() => void handleLogout()}
            >
              登出
            </Button>
          </Group>
        </Stack>
      </Paper>
    </Stack>
  )
}
