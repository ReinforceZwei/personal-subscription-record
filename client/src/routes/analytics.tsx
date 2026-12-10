import { useMemo, useState } from 'react'
import { createFileRoute, Link, redirect } from '@tanstack/react-router'
import { BarChart, DonutChart } from '@mantine/charts'
import {
  Badge,
  Box,
  Button,
  Card,
  ColorSwatch,
  Container,
  Divider,
  Group,
  Paper,
  Progress,
  SegmentedControl,
  Select,
  SimpleGrid,
  Skeleton,
  Stack,
  Text,
  Title,
} from '@mantine/core'
import { DatePickerInput } from '@mantine/dates'
import {
  IconArrowDownRight,
  IconArrowUpRight,
  IconCalendar,
  IconFilterOff,
  IconScale,
} from '@tabler/icons-react'
import dayjs from 'dayjs'
import { orderCurrencies } from '@/lib/currencies'
import {
  formatCurrency,
  fromMinorUnits,
  pb,
  toMinorUnits,
  type BudgetPeriod,
} from '@/lib/pocketbase'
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

type DatePreset = 'thisMonth' | 'lastMonth' | 'last3Months' | 'thisYear' | 'all' | 'custom'

const PERIOD_LABELS: Record<BudgetPeriod, string> = {
  weekly: '每週',
  monthly: '每月',
  yearly: '每年',
}

const FALLBACK_COLORS = [
  '#228be6',
  '#12b886',
  '#fd7e14',
  '#be4bdb',
  '#15aabf',
  '#e64980',
  '#82c91e',
  '#4c6ef5',
  '#fab005',
]

function getPresetRange(preset: Exclude<DatePreset, 'custom'>): {
  from: string
  to: string
} {
  const now = dayjs()
  switch (preset) {
    case 'thisMonth':
      return {
        from: now.startOf('month').format('YYYY-MM-DD'),
        to: now.endOf('month').format('YYYY-MM-DD'),
      }
    case 'lastMonth': {
      const prev = now.subtract(1, 'month')
      return {
        from: prev.startOf('month').format('YYYY-MM-DD'),
        to: prev.endOf('month').format('YYYY-MM-DD'),
      }
    }
    case 'last3Months':
      return {
        from: now.subtract(2, 'month').startOf('month').format('YYYY-MM-DD'),
        to: now.endOf('month').format('YYYY-MM-DD'),
      }
    case 'thisYear':
      return {
        from: now.startOf('year').format('YYYY-MM-DD'),
        to: now.endOf('year').format('YYYY-MM-DD'),
      }
    case 'all':
      return { from: '', to: '' }
  }
}

function toDateStr(val: Date | string | null): string {
  if (!val) return ''
  return dayjs(val).format('YYYY-MM-DD')
}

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
    useBudgetProgress()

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

  const monthlyChartData = useMemo(() => {
    const items = (byMonth?.items ?? []).filter(
      (item) => item.currency === chartCurrency,
    )
    return items.map((item) => ({
      month: item.month,
      收入: fromMinorUnits(item.income, chartCurrency),
      支出: fromMinorUnits(item.expense, chartCurrency),
    }))
  }, [byMonth?.items, chartCurrency])

  const categoryBreakdown = useMemo(() => {
    const items = (byCategory?.items ?? [])
      .filter((item) => item.currency === chartCurrency)
      .map((item, idx) => {
        const valueMinor =
          categoryMetric === 'expense' ? item.expense : item.income
        return {
          ...item,
          valueMinor,
          colorHex:
            item.color && item.color.trim() !== ''
              ? item.color
              : FALLBACK_COLORS[idx % FALLBACK_COLORS.length],
        }
      })
      .filter((item) => item.valueMinor > 0)
      .sort((a, b) => b.valueMinor - a.valueMinor)

    const totalMinor = items.reduce((sum, item) => sum + item.valueMinor, 0)
    return { items, totalMinor }
  }, [byCategory?.items, chartCurrency, categoryMetric])

  const donutData = useMemo(
    () =>
      categoryBreakdown.items.map((item) => ({
        name: item.categoryName || '未分類',
        value: fromMinorUnits(item.valueMinor, chartCurrency),
        color: item.colorHex,
      })),
    [categoryBreakdown.items, chartCurrency],
  )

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

        {/* Filters */}
        <Paper withBorder p="md" radius="md">
          <Stack gap="sm">
            <Box style={{ overflowX: 'auto' }}>
              <SegmentedControl
                value={preset}
                onChange={handlePresetChange}
                data={[
                  { label: '本月', value: 'thisMonth' },
                  { label: '上月', value: 'lastMonth' },
                  { label: '近 3 個月', value: 'last3Months' },
                  { label: '今年', value: 'thisYear' },
                  { label: '全部', value: 'all' },
                  ...(preset === 'custom'
                    ? [{ label: '自訂', value: 'custom' }]
                    : []),
                ]}
              />
            </Box>

            <SimpleGrid cols={{ base: 1, sm: 2, md: 3 }} spacing="sm">
              <DatePickerInput
                label="開始日期"
                placeholder="不限"
                valueFormat="YYYY-MM-DD"
                leftSection={<IconCalendar size={16} />}
                clearable
                value={fromDate || null}
                onChange={(val) => {
                  setPreset('custom')
                  setFromDate(toDateStr(val))
                }}
              />
              <DatePickerInput
                label="結束日期"
                placeholder="不限"
                valueFormat="YYYY-MM-DD"
                leftSection={<IconCalendar size={16} />}
                clearable
                value={toDate || null}
                onChange={(val) => {
                  setPreset('custom')
                  setToDate(toDateStr(val))
                }}
              />
              <Select
                label="幣別"
                placeholder="全部幣別"
                searchable
                clearable
                data={currencyOptions}
                value={currency || null}
                onChange={(val) => setCurrency(val ?? '')}
              />
            </SimpleGrid>

            <SimpleGrid cols={{ base: 1, sm: 2, md: 4 }} spacing="sm">
              <Select
                label="帳戶"
                placeholder="全部帳戶"
                searchable
                clearable
                data={accounts.map((a) => ({
                  value: a.id,
                  label: `${a.name} (${a.currency})`,
                }))}
                value={accountId || null}
                onChange={(val) => setAccountId(val ?? '')}
              />
              <Select
                label="分類"
                placeholder="全部分類"
                searchable
                clearable
                data={categories.map((c) => ({
                  value: c.id,
                  label: c.name,
                }))}
                value={categoryId || null}
                onChange={(val) => setCategoryId(val ?? '')}
              />
              <Select
                label="收款人"
                placeholder="全部收款人"
                searchable
                clearable
                data={payees.map((p) => ({
                  value: p.id,
                  label: p.name,
                }))}
                value={payeeId || null}
                onChange={(val) => setPayeeId(val ?? '')}
              />
              <Select
                label="標籤"
                placeholder="全部標籤"
                searchable
                clearable
                data={tags.map((t) => ({
                  value: t.id,
                  label: t.name,
                }))}
                value={tagId || null}
                onChange={(val) => setTagId(val ?? '')}
              />
            </SimpleGrid>
          </Stack>
        </Paper>

        {/* Summary KPI Cards */}
        {summaryLoading ? (
          <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="md">
            <Skeleton height={96} radius="md" />
            <Skeleton height={96} radius="md" />
            <Skeleton height={96} radius="md" />
          </SimpleGrid>
        ) : (summary?.byCurrency.length ?? 0) === 0 ? (
          <Card withBorder p="lg" radius="md">
            <Text c="dimmed" ta="center">
              此篩選條件下尚無交易紀錄
            </Text>
          </Card>
        ) : (
          <Stack gap="md">
            {summary!.byCurrency.map((curr) => (
              <Stack key={curr.currency} gap="xs">
                {summary!.byCurrency.length > 1 && (
                  <Group gap="xs">
                    <Badge variant="light" size="md">
                      {curr.currency}
                    </Badge>
                    <Text size="xs" c="dimmed">
                      共 {curr.count} 筆交易
                    </Text>
                  </Group>
                )}
                <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="md">
                  <Card withBorder p="md" radius="md">
                    <Group justify="space-between" mb={4}>
                      <Text size="sm" c="dimmed">
                        總支出
                      </Text>
                      <IconArrowUpRight size={18} color="var(--mantine-color-red-6)" />
                    </Group>
                    <Text size="xl" fw={700} c="red.6">
                      {formatCurrency(curr.expense, curr.currency)}
                    </Text>
                    {summary!.byCurrency.length === 1 && (
                      <Text size="xs" c="dimmed" mt={4}>
                        共 {curr.count} 筆交易
                      </Text>
                    )}
                  </Card>

                  <Card withBorder p="md" radius="md">
                    <Group justify="space-between" mb={4}>
                      <Text size="sm" c="dimmed">
                        總收入
                      </Text>
                      <IconArrowDownRight
                        size={18}
                        color="var(--mantine-color-teal-6)"
                      />
                    </Group>
                    <Text size="xl" fw={700} c="teal.6">
                      {formatCurrency(curr.income, curr.currency)}
                    </Text>
                  </Card>

                  <Card withBorder p="md" radius="md">
                    <Group justify="space-between" mb={4}>
                      <Text size="sm" c="dimmed">
                        淨收支
                      </Text>
                      <IconScale size={18} color="var(--mantine-color-blue-6)" />
                    </Group>
                    <Text
                      size="xl"
                      fw={700}
                      c={curr.net >= 0 ? 'blue.6' : 'red.6'}
                    >
                      {curr.net >= 0 ? '+' : ''}
                      {formatCurrency(curr.net, curr.currency)}
                    </Text>
                  </Card>
                </SimpleGrid>
              </Stack>
            ))}
          </Stack>
        )}

        {/* Budget Progress Cards */}
        <Stack gap="sm">
          <Group justify="space-between" align="center">
            <Title order={3}>預算進度</Title>
            <Button
              component={Link}
              to="/manage"
              variant="subtle"
              size="xs"
            >
              管理預算
            </Button>
          </Group>

          {budgetsLoading ? (
            <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="md">
              <Skeleton height={120} radius="md" />
              <Skeleton height={120} radius="md" />
            </SimpleGrid>
          ) : (budgetProgress?.items.length ?? 0) === 0 ? (
            <Card withBorder p="lg" radius="md">
              <Group justify="space-between" align="center">
                <Text c="dimmed" size="sm">
                  尚未設定任何啟用的預算
                </Text>
                <Button
                  component={Link}
                  to="/manage"
                  variant="light"
                  size="xs"
                >
                  前往設定
                </Button>
              </Group>
            </Card>
          ) : (
            <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="md">
              {budgetProgress!.items.map((item) => {
                const isOver = item.percent > 100
                const isNear = item.percent >= 80 && item.percent <= 100
                const progressColor = isOver
                  ? 'red'
                  : isNear
                    ? 'orange'
                    : 'blue'

                return (
                  <Card key={item.budgetId} withBorder p="md" radius="md">
                    <Stack gap="xs">
                      <Group justify="space-between" align="flex-start">
                        <Box>
                          <Group gap="xs">
                            <Text fw={600}>{item.name}</Text>
                            <Badge size="xs" variant="light">
                              {PERIOD_LABELS[item.period] ?? item.period}
                            </Badge>
                          </Group>
                          <Text size="xs" c="dimmed" mt={2}>
                            {item.windowStart} ~ {item.windowEnd} ·{' '}
                            {item.transactionCount} 筆支出
                          </Text>
                        </Box>
                        <Badge
                          color={progressColor}
                          variant={isOver ? 'filled' : 'light'}
                        >
                          {item.percent.toFixed(1)}%
                        </Badge>
                      </Group>

                      <Progress
                        value={Math.min(item.percent, 100)}
                        color={progressColor}
                        size="lg"
                        radius="xl"
                      />

                      <Group justify="space-between" fz="sm">
                        <Text size="sm">
                          已用{' '}
                          <Text span fw={600}>
                            {formatCurrency(item.spent, item.currency)}
                          </Text>{' '}
                          / {formatCurrency(item.amount, item.currency)}
                        </Text>
                        <Text
                          size="sm"
                          fw={600}
                          c={item.remaining < 0 ? 'red.6' : 'dimmed'}
                        >
                          {item.remaining < 0
                            ? `超支 ${formatCurrency(Math.abs(item.remaining), item.currency)}`
                            : `剩餘 ${formatCurrency(item.remaining, item.currency)}`}
                        </Text>
                      </Group>
                    </Stack>
                  </Card>
                )
              })}
            </SimpleGrid>
          )}
        </Stack>

        {/* Charts Section */}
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
          {/* Monthly BarChart */}
          <Card withBorder p="md" radius="md">
            <Stack gap="md">
              <Group justify="space-between" align="center">
                <Title order={4}>每月收支趨勢</Title>
                <Badge variant="light">{chartCurrency}</Badge>
              </Group>

              {byMonthLoading ? (
                <Skeleton height={260} radius="md" />
              ) : monthlyChartData.length === 0 ? (
                <Box py="xl">
                  <Text c="dimmed" ta="center" size="sm">
                    尚無 {chartCurrency} 的月度資料
                  </Text>
                </Box>
              ) : (
                <BarChart
                  h={260}
                  data={monthlyChartData}
                  dataKey="month"
                  series={[
                    { name: '收入', color: 'teal.6' },
                    { name: '支出', color: 'red.6' },
                  ]}
                  withLegend
                  tickLine="y"
                  valueFormatter={(value) =>
                    formatCurrency(
                      toMinorUnits(value, chartCurrency),
                      chartCurrency,
                    )
                  }
                />
              )}
            </Stack>
          </Card>

          {/* Category DonutChart + Breakdown */}
          <Card withBorder p="md" radius="md">
            <Stack gap="md">
              <Group justify="space-between" align="center">
                <Title order={4}>分類佔比</Title>
                <Group gap="xs">
                  <SegmentedControl
                    size="xs"
                    value={categoryMetric}
                    onChange={(val) =>
                      setCategoryMetric(val as 'expense' | 'income')
                    }
                    data={[
                      { label: '支出', value: 'expense' },
                      { label: '收入', value: 'income' },
                    ]}
                  />
                  <Badge variant="light">{chartCurrency}</Badge>
                </Group>
              </Group>

              {byCategoryLoading ? (
                <Skeleton height={260} radius="md" />
              ) : donutData.length === 0 ? (
                <Box py="xl">
                  <Text c="dimmed" ta="center" size="sm">
                    尚無 {chartCurrency} 的分類
                    {categoryMetric === 'expense' ? '支出' : '收入'}資料
                  </Text>
                </Box>
              ) : (
                <Stack gap="md">
                  <Group justify="center">
                    <DonutChart
                      size={180}
                      thickness={26}
                      data={donutData}
                      tooltipDataSource="segment"
                      valueFormatter={(value) =>
                        formatCurrency(
                          toMinorUnits(value, chartCurrency),
                          chartCurrency,
                        )
                      }
                    />
                  </Group>

                  <Divider />

                  <Stack gap="xs">
                    {categoryBreakdown.items.map((item) => {
                      const pct =
                        categoryBreakdown.totalMinor > 0
                          ? (item.valueMinor / categoryBreakdown.totalMinor) *
                            100
                          : 0
                      return (
                        <Group
                          key={`${item.categoryId || 'uncategorized'}-${item.currency}`}
                          justify="space-between"
                          wrap="nowrap"
                        >
                          <Group gap="xs" wrap="nowrap" style={{ minWidth: 0 }}>
                            <ColorSwatch
                              color={item.colorHex}
                              size={12}
                              withShadow={false}
                            />
                            <Text size="sm" truncate>
                              {item.categoryName || '未分類'}
                            </Text>
                            <Text size="xs" c="dimmed">
                              ({item.count})
                            </Text>
                          </Group>
                          <Group gap="sm" wrap="nowrap">
                            <Text size="xs" c="dimmed">
                              {pct.toFixed(1)}%
                            </Text>
                            <Text size="sm" fw={600}>
                              {formatCurrency(item.valueMinor, chartCurrency)}
                            </Text>
                          </Group>
                        </Group>
                      )
                    })}
                  </Stack>
                </Stack>
              )}
            </Stack>
          </Card>
        </SimpleGrid>
      </Stack>
    </Container>
  )
}
