import { createFileRoute, redirect } from '@tanstack/react-router'
import { Box, Container, Scroller, Stack, Tabs, Title } from '@mantine/core'
import { AccountsTab } from '@/features/manage/AccountsTab'
import { BudgetsTab } from '@/features/manage/BudgetsTab'
import { CategoriesTab } from '@/features/manage/CategoriesTab'
import { PayeesTab } from '@/features/manage/PayeesTab'
import { SettingsTab } from '@/features/manage/SettingsTab'
import { TagsTab } from '@/features/manage/TagsTab'
import { TemplatesTab } from '@/features/manage/TemplatesTab'
import { pb } from '@/lib/pocketbase'
import { useUserSettings } from '@/lib/queries'

export const Route = createFileRoute('/manage')({
  beforeLoad: () => {
    if (!pb.authStore.isValid) {
      throw redirect({ to: '/login' })
    }
  },
  component: ManagePage,
})

function ManagePage() {
  const { data: userSettings } = useUserSettings()
  const favCurrencies = userSettings?.favCurrencies ?? ['HKD', 'USD', 'JPY']

  return (
    <Container size="md" py="md">
      <Stack gap="md">
        <Title order={2}>管理</Title>

        <Tabs defaultValue="accounts" keepMounted={false}>
          <Box style={{ overflowX: 'auto' }} pb={4}>
            <Tabs.List>
              <Scroller>
                <Tabs.Tab value="accounts">帳戶</Tabs.Tab>
                <Tabs.Tab value="categories">分類</Tabs.Tab>
                <Tabs.Tab value="templates">範本</Tabs.Tab>
                <Tabs.Tab value="budgets">預算</Tabs.Tab>
                <Tabs.Tab value="tags">標籤</Tabs.Tab>
                <Tabs.Tab value="payees">收款人</Tabs.Tab>
                <Tabs.Tab value="settings">設定</Tabs.Tab>
              </Scroller>
            </Tabs.List>
          </Box>

          <Tabs.Panel value="accounts" pt="md">
            <AccountsTab favCurrencies={favCurrencies} />
          </Tabs.Panel>

          <Tabs.Panel value="categories" pt="md">
            <CategoriesTab />
          </Tabs.Panel>

          <Tabs.Panel value="templates" pt="md">
            <TemplatesTab favCurrencies={favCurrencies} />
          </Tabs.Panel>

          <Tabs.Panel value="budgets" pt="md">
            <BudgetsTab favCurrencies={favCurrencies} />
          </Tabs.Panel>

          <Tabs.Panel value="tags" pt="md">
            <TagsTab />
          </Tabs.Panel>

          <Tabs.Panel value="payees" pt="md">
            <PayeesTab />
          </Tabs.Panel>

          <Tabs.Panel value="settings" pt="md">
            <SettingsTab />
          </Tabs.Panel>
        </Tabs>
      </Stack>
    </Container>
  )
}
