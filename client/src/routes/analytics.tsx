import { useMemo, useState } from 'react'
import { createFileRoute, redirect } from '@tanstack/react-router'
import {
  Button,
  Container,
  Group,
  Select,
  SimpleGrid,
  Stack,
  Title,
} from '@mantine/core'
import { IconFilterOff } from '@tabler/icons-react'
import { AnalyticsFiltersCard } from '@/features/analytics/AnalyticsFiltersCard'
import { BudgetProgressSection } from '@/features/analytics/BudgetProgressSection'
import { CategoryBreakdownCard } from '@/features/analytics/CategoryBreakdownCard'
import { MonthlyTrendCard } from '@/features/analytics/MonthlyTrendCard'
import { SummaryKpiCards } from '@/features/analytics/SummaryKpiCards'
import { getPresetRange, type DatePreset } from '@/features/analytics/datePresets'
import { orderCurrencies } from '@/lib/currencies'
import { pb } from '@/lib/pocketbase'
import {
  useAccounts,
  useAnalyticsByCategory,
  useAnalyticsByMonth,
  useAnalyticsSummary,
  useBudgetProgress,
  useCategories,
  usePayees,
  useTags,
  useUserSettings,
  type AnalyticsFilter,
} from '@/lib/queries'

export const Route = createFileRoute('/analytics')({
  beforeLoad: () => {
    if (!pb.authStore.isValid) {
      throw redirect({ to: '/login' })
    }
  },
  component: AnalyticsPage,
})

function AnalyticsPage() {
  const initialRange = getPresetRange('thisMonth')
  const [preset, setPreset] = useState<DatePreset>('thisMonth')
  const [fromDate, setFromDate] = useState<string>(initialRange.from)
  const [toDate, setToDate] = useState<string>(initialRange.to)
  const [currency, setCurrency] = useState<string>('')
  const [accountId, setAccountId] = useState<string>('')
  const [categoryId, setCategoryId] = useState<string>('')
  const [payeeId, setPayeeId] = useState<string>('')
  const [tagId, setTagId] = useState<string>('')
  const [categoryMetric, setCategoryMetric] = useState<'expense' | 'income'>(
    'expense',
  )
  const [manualChartCurrency, setManualChartCurrency] = useState<string>('')

  const { data: userSettings } = useUserSettings()
  const { data: accounts = [] } = useAccounts()
  const { data: categories = [] } = useCategories()
  const { data: payees = [] } = usePayees()
  const { data: tags = [] } = useTags()

  const filters: AnalyticsFilter = useMemo(
    () => ({
      from: fromDate || undefined,
      to: toDate || undefined,
      currency: currency || undefined,
      accountId: accountId || undefined,
      categoryId: categoryId || undefined,
      payeeId: payeeId || undefined,
      tagId: tagId || undefined,
    }),
    [fromDate, toDate, currency, accountId, categoryId, payeeId, tagId],
  )

  const { data: summary, isLoading: summaryLoading } =
    useAnalyticsSummary(filters)
  const { data: byMonth, isLoading: byMonthLoading } =
    useAnalyticsByMonth(filters)
  const { data: byCategory, isLoading: byCategoryLoading } =
    useAnalyticsByCategory(filters)
  const { data: budgetProgress, isLoading: budgetsLoading } =
    useBudgetProgress({ asOf: toDate || undefined })

  const currencyOptions = useMemo(() => {
    const accountCurrencies = Array.from(
      new Set(accounts.map((a) => a.currency).filter(Boolean)),
    )
    const ordered = orderCurrencies(
      userSettings?.favCurrencies ?? [],
      accountCurrencies,
    )
    const accountSet = new Set(accountCurrencies)
    // Put currencies that exist in user's accounts first
    const used = ordered.filter((c) => accountSet.has(c.code))
    const rest = ordered.filter((c) => !accountSet.has(c.code))
    return [...used, ...rest].map((c) => ({
      value: c.code,
      label: c.name,
    }))
  }, [accounts, userSettings?.favCurrencies])

  const availableCurrenciesInData = useMemo(
    () => (summary?.byCurrency ?? []).map((c) => c.currency),
    [summary?.byCurrency],
  )

  const chartCurrency = useMemo(() => {
    if (currency) return currency
    if (
      manualChartCurrency &&
      availableCurrenciesInData.includes(manualChartCurrency)
    ) {
      return manualChartCurrency
    }
    const favs = userSettings?.favCurrencies ?? []
    for (const fav of favs) {
      if (availableCurrenciesInData.includes(fav)) return fav
    }
    return availableCurrenciesInData[0] ?? favs[0] ?? 'HKD'
  }, [
    currency,
    manualChartCurrency,
    availableCurrenciesInData,
    userSettings?.favCurrencies,
  ])

  const handlePresetChange = (val: string) => {
    const nextPreset = val as DatePreset
    setPreset(nextPreset)
    if (nextPreset !== 'custom') {
      const range = getPresetRange(nextPreset)
      setFromDate(range.from)
      setToDate(range.to)
    }
  }

  const hasExtraFilters = Boolean(
    currency || accountId || categoryId || payeeId || tagId,
  )

  const clearDimensionFilters = () => {
    setCurrency('')
    setAccountId('')
    setCategoryId('')
    setPayeeId('')
    setTagId('')
  }

  return (
    <Container size="lg" py="md">
      <Stack gap="lg">
        <Group justify="space-between" align="center">
          <Title order={2}>統計</Title>
          {hasExtraFilters && (
            <Button
              variant="subtle"
              color="gray"
              size="xs"
              leftSection={<IconFilterOff size={14} />}
              onClick={clearDimensionFilters}
            >
              清除篩選
            </Button>
          )}
        </Group>

        <AnalyticsFiltersCard
          preset={preset}
          onPresetChange={handlePresetChange}
          fromDate={fromDate}
          toDate={toDate}
          onFromDateChange={(val) => {
            setPreset('custom')
            setFromDate(val)
          }}
          onToDateChange={(val) => {
            setPreset('custom')
            setToDate(val)
          }}
          currency={currency}
          onCurrencyChange={setCurrency}
          currencyOptions={currencyOptions}
          accountId={accountId}
          onAccountIdChange={setAccountId}
          categoryId={categoryId}
          onCategoryIdChange={setCategoryId}
          payeeId={payeeId}
          onPayeeIdChange={setPayeeId}
          tagId={tagId}
          onTagIdChange={setTagId}
          accounts={accounts}
          categories={categories}
          payees={payees}
          tags={tags}
        />

        <SummaryKpiCards
          byCurrency={summary?.byCurrency ?? []}
          isLoading={summaryLoading}
        />

        <BudgetProgressSection
          items={budgetProgress?.items ?? []}
          isLoading={budgetsLoading}
        />

        {availableCurrenciesInData.length > 1 && !currency && (
          <Group justify="flex-end">
            <Select
              label="圖表顯示幣別"
              size="xs"
              w={180}
              data={availableCurrenciesInData.map((c) => ({
                value: c,
                label: c,
              }))}
              value={chartCurrency}
              onChange={(val) => {
                if (val) setManualChartCurrency(val)
              }}
            />
          </Group>
        )}

        <SimpleGrid cols={{ base: 1, lg: 2 }} spacing="md">
          <MonthlyTrendCard
            items={byMonth?.items ?? []}
            chartCurrency={chartCurrency}
            isLoading={byMonthLoading}
          />

          <CategoryBreakdownCard
            items={byCategory?.items ?? []}
            chartCurrency={chartCurrency}
            categoryMetric={categoryMetric}
            onMetricChange={setCategoryMetric}
            isLoading={byCategoryLoading}
          />
        </SimpleGrid>
      </Stack>
    </Container>
  )
}
