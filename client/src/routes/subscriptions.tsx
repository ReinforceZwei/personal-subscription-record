import { useMemo, useState } from 'react'
import { createFileRoute, redirect } from '@tanstack/react-router'
import {
  ActionIcon,
  Alert,
  Badge,
  Box,
  Button,
  Card,
  Container,
  Group,
  Modal,
  MultiSelect,
  NumberInput,
  Paper,
  SegmentedControl,
  Select,
  Skeleton,
  Stack,
  Switch,
  Text,
  Textarea,
  TextInput,
  Title,
  Tooltip,
} from '@mantine/core'
import { DatePickerInput, DateTimePicker } from '@mantine/dates'
import { useForm } from '@mantine/form'
import { notifications } from '@mantine/notifications'
import {
  IconBellRinging,
  IconCalculator,
  IconCheck,
  IconEdit,
  IconPlus,
  IconRepeat,
  IconTrash,
} from '@tabler/icons-react'
import dayjs from 'dayjs'
import { CurrencyCalculatorModal } from '@/components/CurrencyCalculatorModal'
import { getCurrencyInfo, orderCurrencies } from '@/lib/currencies'
import {
  formatCurrency,
  fromMinorUnits,
  getCurrencyExponent,
  pb,
  toMinorUnits,
  type Account,
  type Category,
  type Payee,
  type RecurringPlan,
  type Tag,
  type TransactionType,
} from '@/lib/pocketbase'
import {
  useAccounts,
  useCategories,
  useConfirmRecurringPlan,
  useCreateRecurringPlan,
  useDeleteRecurringPlan,
  usePayees,
  useRecurringPlans,
  useReminders,
  useTags,
  useUpdateRecurringPlan,
  useUserSettings,
} from '@/lib/queries'
import {
  formatRRuleLabel,
  parseRRuleToPreset,
  presetToRRule,
  validateRRule,
  type RRulePreset,
} from '@/lib/rrule'
import { needsAccountAmount } from '@/lib/transaction'

export const Route = createFileRoute('/subscriptions')({
  beforeLoad: () => {
    if (!pb.authStore.isValid) {
      throw redirect({ to: '/login' })
    }
  },
  component: SubscriptionsPage,
})

interface ConfirmModalProps {
  plan: RecurringPlan | null
  account?: Account
  onClose: () => void
}

function ConfirmReminderModal({ plan, account, onClose }: ConfirmModalProps) {
  const confirmPlan = useConfirmRecurringPlan()
  const crossCurrency = plan
    ? needsAccountAmount(plan.currency, account?.currency)
    : false

  const form = useForm<{
    amountMajor: number | string
    date: Date | string | null
    accountAmountMajor: number | string
  }>({
    initialValues: {
      amountMajor: plan ? fromMinorUnits(plan.amount, plan.currency) : '',
      date: plan?.nextDueDate ? new Date(plan.nextDueDate) : new Date(),
      accountAmountMajor: '',
    },
    validate: {
      amountMajor: (val) => {
        const num = typeof val === 'number' ? val : Number(val) || 0
        return num <= 0 ? '請輸入大於 0 的金額' : null
      },
      accountAmountMajor: (val) => {
        if (!crossCurrency) return null
        const num = typeof val === 'number' ? val : Number(val) || 0
        return num <= 0
          ? `跨幣別帳戶請輸入折算後的 ${account?.currency ?? ''} 帳戶金額`
          : null
      },
      date: (val) => (!val ? '請選擇入帳日期與時間' : null),
    },
  })

  const [calcOpen, setCalcOpen] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  if (!plan) return null

  const numericAmount =
    typeof form.values.amountMajor === 'number'
      ? form.values.amountMajor
      : Number(form.values.amountMajor) || 0

  const handleSubmit = async (values: typeof form.values) => {
    setErrorMsg(null)

    const submitAmount =
      typeof values.amountMajor === 'number'
        ? values.amountMajor
        : Number(values.amountMajor) || 0
    const submitAccountAmount =
      typeof values.accountAmountMajor === 'number'
        ? values.accountAmountMajor
        : Number(values.accountAmountMajor) || 0

    const isoDate =
      values.date instanceof Date
        ? values.date.toISOString()
        : values.date
          ? new Date(values.date).toISOString()
          : new Date().toISOString()

    try {
      await confirmPlan.mutateAsync({
        id: plan.id,
        amount: toMinorUnits(submitAmount, plan.currency),
        date: isoDate,
        ...(crossCurrency && account
          ? {
              accountAmount: toMinorUnits(
                submitAccountAmount,
                account.currency,
              ),
            }
          : {}),
      })
      notifications.show({
        title: '已確認入帳',
        message: `已為「${plan.name}」建立交易紀錄並推進下次到期日`,
        color: 'teal',
      })
      onClose()
    } catch (err) {
      const msg = err instanceof Error ? err.message : '確認入帳失敗，請稍後再試'
      setErrorMsg(msg)
    }
  }

  return (
    <>
      <form onSubmit={form.onSubmit(handleSubmit)}>
        <Stack gap="sm">
          <Text size="sm" c="dimmed">
            確認「{plan.name}」本次入帳金額與日期（將依週期自動推進下次到期日）：
          </Text>

          <NumberInput
            label={`金額 (${plan.currency})`}
            required
            min={0}
            decimalScale={getCurrencyExponent(plan.currency)}
            leftSection={
              <Text size="xs" c="dimmed">
                {getCurrencyInfo(plan.currency).symbol}
              </Text>
            }
            hideControls
            {...form.getInputProps('amountMajor')}
          />

          {crossCurrency && account && (
            <Group align="flex-end" gap="xs" wrap="nowrap">
              <NumberInput
                label={`帳戶折算金額 (${account.currency})`}
                placeholder="0.00"
                required
                min={0}
                decimalScale={getCurrencyExponent(account.currency)}
                leftSection={
                  <Text size="xs" c="dimmed">
                    {getCurrencyInfo(account.currency).symbol}
                  </Text>
                }
                hideControls
                style={{ flex: 1 }}
                {...form.getInputProps('accountAmountMajor')}
              />
              <Tooltip label="開啟匯率計算機">
                <ActionIcon
                  variant="light"
                  size={36}
                  onClick={() => setCalcOpen(true)}
                  aria-label="開啟匯率計算機"
                >
                  <IconCalculator size={18} />
                </ActionIcon>
              </Tooltip>
            </Group>
          )}

          <DateTimePicker
            label="入帳日期與時間"
            valueFormat="YYYY-MM-DD HH:mm"
            required
            {...form.getInputProps('date')}
          />

          {errorMsg && (
            <Text c="red" size="sm">
              {errorMsg}
            </Text>
          )}

          <Group justify="flex-end" mt="xs">
            <Button variant="default" onClick={onClose}>
              取消
            </Button>
            <Button
              type="submit"
              color="teal"
              leftSection={<IconCheck size={16} />}
              loading={confirmPlan.isPending}
            >
              確認入帳
            </Button>
          </Group>
        </Stack>
      </form>

      {account && (
        <CurrencyCalculatorModal
          opened={calcOpen}
          onClose={() => setCalcOpen(false)}
          initialFromCurrency={plan.currency}
          initialToCurrency={account.currency}
          initialAmount={numericAmount > 0 ? numericAmount : undefined}
          onApply={(converted) =>
            form.setFieldValue('accountAmountMajor', converted)
          }
        />
      )}
    </>
  )
}

interface PlanFormProps {
  editingPlan: RecurringPlan | null
  accounts: Account[]
  categories: Category[]
  payees: Payee[]
  tags: Tag[]
  favCurrencies: string[]
  onClose: () => void
}

function RecurringPlanForm({
  editingPlan,
  accounts,
  categories,
  payees,
  tags,
  favCurrencies,
  onClose,
}: PlanFormProps) {
  const createPlan = useCreateRecurringPlan()
  const updatePlan = useUpdateRecurringPlan()

  const enabledAccounts = useMemo(
    () => accounts.filter((a) => a.enabled || a.id === editingPlan?.accountId),
    [accounts, editingPlan?.accountId],
  )
  const enabledCategories = useMemo(
    () =>
      categories.filter((c) => c.enabled || c.id === editingPlan?.categoryId),
    [categories, editingPlan?.categoryId],
  )
  const enabledPayees = useMemo(
    () => payees.filter((p) => p.enabled || p.id === editingPlan?.payeeId),
    [payees, editingPlan?.payeeId],
  )
  const enabledTags = useMemo(
    () =>
      tags.filter(
        (t) => t.enabled || editingPlan?.tagIds?.includes(t.id),
      ),
    [tags, editingPlan?.tagIds],
  )

  const defaultAccount = enabledAccounts[0]
  const defaultCategory = enabledCategories[0]
  const defaultCurrency =
    editingPlan?.currency ||
    favCurrencies[0] ||
    defaultAccount?.currency ||
    'HKD'

  const parsedRRule = useMemo(
    () =>
      editingPlan?.rrule
        ? parseRRuleToPreset(editingPlan.rrule)
        : { preset: 'monthly' as RRulePreset, intervalMonths: 2, customRRule: '' },
    [editingPlan],
  )

  const form = useForm<{
    name: string
    description: string
    type: TransactionType
    currency: string
    amountMajor: number | string
    accountId: string
    categoryId: string
    payeeId: string
    tagIds: string[]
    transactionName: string
    transactionDescription: string
    preset: RRulePreset
    intervalMonths: number | string
    customRRule: string
    nextDueDate: Date | string | null
    autoCreate: boolean
    remindBefore: number | string
    enabled: boolean
  }>({
    initialValues: {
      name: editingPlan?.name ?? '',
      description: editingPlan?.description ?? '',
      type: editingPlan?.type ?? 'expense',
      currency: defaultCurrency,
      amountMajor: editingPlan
        ? fromMinorUnits(editingPlan.amount, editingPlan.currency)
        : '',
      accountId: editingPlan?.accountId ?? defaultAccount?.id ?? '',
      categoryId: editingPlan?.categoryId ?? defaultCategory?.id ?? '',
      payeeId: editingPlan?.payeeId ?? '',
      tagIds: editingPlan?.tagIds ?? [],
      transactionName: editingPlan?.transactionName ?? '',
      transactionDescription: editingPlan?.transactionDescription ?? '',
      preset: parsedRRule.preset,
      intervalMonths: parsedRRule.intervalMonths,
      customRRule: parsedRRule.customRRule,
      nextDueDate: editingPlan?.nextDueDate
        ? new Date(editingPlan.nextDueDate)
        : new Date(),
      autoCreate: editingPlan?.autoCreate ?? false,
      remindBefore: editingPlan?.remindBefore ?? 3,
      enabled: editingPlan?.enabled ?? true,
    },
    validate: {
      name: (val) => (!val.trim() ? '請輸入週期計畫名稱' : null),
      amountMajor: (val) => {
        const num = typeof val === 'number' ? val : Number(val) || 0
        return num <= 0 ? '請輸入大於 0 的金額' : null
      },
      accountId: (val) => (!val ? '請選擇帳戶' : null),
      categoryId: (val) => (!val ? '請選擇分類' : null),
      customRRule: (_val, values) => {
        if (values.preset !== 'custom') return null
        const rrule = presetToRRule(
          values.preset,
          typeof values.intervalMonths === 'number'
            ? values.intervalMonths
            : Number(values.intervalMonths) || 2,
          values.customRRule,
        )
        return validateRRule(rrule)
      },
      nextDueDate: (val) => (!val ? '請選擇下次到期日' : null),
    },
  })

  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const selectedAccount = useMemo(
    () => enabledAccounts.find((a) => a.id === form.values.accountId),
    [enabledAccounts, form.values.accountId],
  )

  const currencyOptions = useMemo(() => {
    const ordered = orderCurrencies(favCurrencies, [
      form.values.currency,
      selectedAccount?.currency ?? '',
    ])
    return ordered.map((c) => ({ value: c.code, label: c.name }))
  }, [favCurrencies, form.values.currency, selectedAccount?.currency])

  const computedRRule = useMemo(
    () =>
      presetToRRule(
        form.values.preset,
        typeof form.values.intervalMonths === 'number'
          ? form.values.intervalMonths
          : Number(form.values.intervalMonths) || 2,
        form.values.customRRule,
      ),
    [form.values.preset, form.values.intervalMonths, form.values.customRRule],
  )

  const handleSubmit = async (values: typeof form.values) => {
    setErrorMsg(null)

    const trimmedName = values.name.trim()
    const numericAmount =
      typeof values.amountMajor === 'number'
        ? values.amountMajor
        : Number(values.amountMajor) || 0

    const rruleErr = validateRRule(computedRRule)
    if (rruleErr) {
      setErrorMsg(rruleErr)
      return
    }

    const dueIso = dayjs(values.nextDueDate).format('YYYY-MM-DD') + 'T00:00:00.000Z'

    const payload = {
      name: trimmedName,
      description: values.description.trim(),
      transactionName: values.transactionName.trim(),
      transactionDescription: values.transactionDescription.trim(),
      type: values.type,
      amount: toMinorUnits(numericAmount, values.currency),
      currency: values.currency.trim().toUpperCase(),
      accountId: values.accountId,
      categoryId: values.categoryId,
      payeeId: values.payeeId,
      tagIds: values.tagIds,
      rrule: computedRRule,
      nextDueDate: dueIso,
      autoCreate: values.autoCreate,
      remindBefore: values.autoCreate
        ? 0
        : Math.max(
            0,
            typeof values.remindBefore === 'number'
              ? values.remindBefore
              : Number(values.remindBefore) || 0,
          ),
      enabled: values.enabled,
    }

    try {
      if (editingPlan) {
        await updatePlan.mutateAsync({ id: editingPlan.id, input: payload })
        notifications.show({
          title: '已更新',
          message: `已更新「${trimmedName}」`,
          color: 'teal',
        })
      } else {
        await createPlan.mutateAsync(payload)
        notifications.show({
          title: '已建立',
          message: `已建立「${trimmedName}」`,
          color: 'teal',
        })
      }
      onClose()
    } catch (err) {
      const msg = err instanceof Error ? err.message : '儲存失敗，請稍後再試'
      setErrorMsg(msg)
    }
  }

  return (
    <form onSubmit={form.onSubmit(handleSubmit)}>
      <Stack gap="sm">
        <SegmentedControl
          fullWidth
          value={form.values.type}
          onChange={(val) =>
            form.setFieldValue('type', val as TransactionType)
          }
          data={[
            { label: '支出', value: 'expense' },
            { label: '收入', value: 'income' },
          ]}
        />

        <TextInput
          label="計畫名稱"
          placeholder="例如：Netflix、房租、薪資"
          required
          {...form.getInputProps('name')}
        />

        <Group align="flex-end" gap="xs" wrap="nowrap">
          <Select
            label="貨幣"
            data={currencyOptions}
            {...form.getInputProps('currency')}
            onChange={(val) => {
              if (val) form.setFieldValue('currency', val)
            }}
            searchable
            style={{ width: 150 }}
          />
          <NumberInput
            label="金額"
            placeholder="0.00"
            required
            min={0}
            decimalScale={getCurrencyExponent(form.values.currency)}
            leftSection={
              <Text size="xs" c="dimmed">
                {getCurrencyInfo(form.values.currency).symbol}
              </Text>
            }
            hideControls
            style={{ flex: 1 }}
            {...form.getInputProps('amountMajor')}
          />
        </Group>

        <Select
          label="帳戶"
          placeholder="選擇帳戶"
          required
          data={enabledAccounts.map((a) => ({
            value: a.id,
            label: `${a.name} (${a.currency})`,
          }))}
          {...form.getInputProps('accountId')}
          value={form.values.accountId || null}
          onChange={(v) => form.setFieldValue('accountId', v ?? '')}
          searchable
        />

        <Select
          label="分類"
          placeholder="選擇分類"
          required
          data={enabledCategories.map((c) => ({
            value: c.id,
            label: c.name,
          }))}
          {...form.getInputProps('categoryId')}
          value={form.values.categoryId || null}
          onChange={(v) => form.setFieldValue('categoryId', v ?? '')}
          searchable
        />

        <Select
          label="交易對象"
          placeholder="選填"
          data={enabledPayees.map((p) => ({ value: p.id, label: p.name }))}
          {...form.getInputProps('payeeId')}
          value={form.values.payeeId || null}
          onChange={(v) => form.setFieldValue('payeeId', v ?? '')}
          searchable
          clearable
        />

        <MultiSelect
          label="標籤"
          placeholder="選填"
          data={enabledTags.map((t) => ({ value: t.id, label: t.name }))}
          searchable
          clearable
          {...form.getInputProps('tagIds')}
        />

        <Paper withBorder p="sm" radius="md">
          <Stack gap="xs">
            <Text size="sm" fw={500}>
              重複週期
            </Text>
            <SegmentedControl
              fullWidth
              value={form.values.preset}
              onChange={(val) =>
                form.setFieldValue('preset', val as RRulePreset)
              }
              data={[
                { label: '每月', value: 'monthly' },
                { label: '每週', value: 'weekly' },
                { label: '每年', value: 'yearly' },
                { label: '每 N 個月', value: 'every_n_months' },
                { label: '自訂', value: 'custom' },
              ]}
            />

            {form.values.preset === 'every_n_months' && (
              <NumberInput
                label="間隔月數 (N)"
                min={2}
                max={120}
                allowDecimal={false}
                {...form.getInputProps('intervalMonths')}
              />
            )}

            {form.values.preset === 'custom' && (
              <TextInput
                label="RFC 5545 RRULE"
                placeholder="例如：FREQ=MONTHLY;BYMONTHDAY=15"
                {...form.getInputProps('customRRule')}
              />
            )}

            <Group justify="space-between">
              <Text size="xs" c="dimmed">
                規則預覽：{formatRRuleLabel(computedRRule)}
              </Text>
              <Text size="xs" c="dimmed" ff="monospace">
                {computedRRule || '-'}
              </Text>
            </Group>
          </Stack>
        </Paper>

        <DatePickerInput
          label="下次到期日"
          valueFormat="YYYY-MM-DD"
          required
          {...form.getInputProps('nextDueDate')}
        />

        <Switch
          label="到期自動入帳"
          description="開啟後系統將於到期日自動建立交易；關閉則改為站內待確認提醒"
          {...form.getInputProps('autoCreate', { type: 'checkbox' })}
        />

        {!form.values.autoCreate && (
          <NumberInput
            label="提前提醒天數"
            description="0 代表到期當天才提醒"
            min={0}
            max={90}
            allowDecimal={false}
            {...form.getInputProps('remindBefore')}
          />
        )}

        <TextInput
          label="入帳交易名稱"
          placeholder="留空則使用計畫名稱"
          {...form.getInputProps('transactionName')}
        />

        <Textarea
          label="入帳交易備註"
          placeholder="選填"
          autosize
          minRows={2}
          maxRows={3}
          {...form.getInputProps('transactionDescription')}
        />

        <Textarea
          label="計畫備註"
          placeholder="選填"
          autosize
          minRows={2}
          maxRows={3}
          {...form.getInputProps('description')}
        />

        <Switch
          label="啟用此週期計畫"
          {...form.getInputProps('enabled', { type: 'checkbox' })}
        />

        {errorMsg && (
          <Text c="red" size="sm">
            {errorMsg}
          </Text>
        )}

        <Group justify="flex-end" mt="xs">
          <Button variant="default" onClick={onClose}>
            取消
          </Button>
          <Button
            type="submit"
            loading={createPlan.isPending || updatePlan.isPending}
          >
            儲存
          </Button>
        </Group>
      </Stack>
    </form>
  )
}

function SubscriptionsPage() {
  const { data: reminders = [], isLoading: remindersLoading } = useReminders()
  const { data: plans = [], isLoading: plansLoading } = useRecurringPlans()
  const { data: accounts = [] } = useAccounts()
  const { data: categories = [] } = useCategories()
  const { data: payees = [] } = usePayees()
  const { data: tags = [] } = useTags()
  const { data: userSettings } = useUserSettings()
  const updatePlan = useUpdateRecurringPlan()
  const deletePlan = useDeleteRecurringPlan()

  const accountMap = useMemo(
    () => Object.fromEntries(accounts.map((a) => [a.id, a])),
    [accounts],
  )
  const categoryMap = useMemo(
    () => Object.fromEntries(categories.map((c) => [c.id, c])),
    [categories],
  )

  const [confirmingPlan, setConfirmingPlan] = useState<RecurringPlan | null>(
    null,
  )
  const [planModalOpen, setPlanModalOpen] = useState(false)
  const [editingPlan, setEditingPlan] = useState<RecurringPlan | null>(null)
  const [deletingPlan, setDeletingPlan] = useState<RecurringPlan | null>(null)

  const handleToggleEnabled = async (plan: RecurringPlan, next: boolean) => {
    try {
      await updatePlan.mutateAsync({
        id: plan.id,
        input: { enabled: next },
      })
      notifications.show({
        title: next ? '已啟用' : '已停用',
        message: `「${plan.name}」已${next ? '啟用' : '停用'}`,
        color: 'teal',
      })
    } catch {
      notifications.show({
        title: '更新失敗',
        message: '無法切換計畫狀態',
        color: 'red',
      })
    }
  }

  const handleDeletePlan = async () => {
    if (!deletingPlan) return
    try {
      await deletePlan.mutateAsync(deletingPlan.id)
      notifications.show({
        title: '已刪除',
        message: `已刪除「${deletingPlan.name}」`,
        color: 'teal',
      })
      setDeletingPlan(null)
    } catch {
      notifications.show({
        title: '刪除失敗',
        message: '無法刪除此週期計畫',
        color: 'red',
      })
    }
  }

  return (
    <Container size="md" py="md">
      <Stack gap="lg">
        <Group justify="space-between" align="center" wrap="wrap">
          <Title order={2}>週期計畫</Title>
          <Button
            leftSection={<IconPlus size={16} />}
            onClick={() => {
              setEditingPlan(null)
              setPlanModalOpen(true)
            }}
          >
            新增週期計畫
          </Button>
        </Group>

        {/* 待確認提醒 */}
        <Box>
          <Group gap="xs" mb="xs">
            <IconBellRinging size={18} />
            <Title order={4}>待確認提醒</Title>
            {reminders.length > 0 && (
              <Badge size="sm" color="orange" variant="filled">
                {reminders.length}
              </Badge>
            )}
          </Group>

          {remindersLoading ? (
            <Skeleton height={72} radius="md" />
          ) : reminders.length === 0 ? (
            <Alert variant="light" color="gray">
              目前沒有待確認的到期提醒。
            </Alert>
          ) : (
            <Stack gap="xs">
              {reminders.map((plan) => {
                const acc = accountMap[plan.accountId]
                const cat = categoryMap[plan.categoryId]
                return (
                  <Alert
                    key={plan.id}
                    variant="light"
                    color="orange"
                    radius="md"
                  >
                    <Group
                      justify="space-between"
                      align="center"
                      wrap="wrap"
                      gap="sm"
                    >
                      <Stack gap={2}>
                        <Group gap="xs" wrap="wrap">
                          <Text fw={600} size="sm">
                            {plan.name}
                          </Text>
                          <Badge size="sm" variant="outline" color="orange">
                            {formatCurrency(plan.amount, plan.currency)}
                          </Badge>
                          <Badge size="xs" variant="light" color="gray">
                            {formatRRuleLabel(plan.rrule)}
                          </Badge>
                        </Group>
                        <Text size="xs" c="dimmed">
                          到期日：{dayjs(plan.nextDueDate).format('YYYY-MM-DD')}
                          {acc ? ` · ${acc.name}` : ''}
                          {cat ? ` · ${cat.name}` : ''}
                        </Text>
                      </Stack>
                      <Button
                        size="xs"
                        color="orange"
                        leftSection={<IconCheck size={14} />}
                        onClick={() => setConfirmingPlan(plan)}
                      >
                        確認入帳
                      </Button>
                    </Group>
                  </Alert>
                )
              })}
            </Stack>
          )}
        </Box>

        {/* 週期計畫列表 */}
        <Box>
          <Group gap="xs" mb="sm">
            <IconRepeat size={18} />
            <Title order={4}>所有週期計畫</Title>
          </Group>

          {plansLoading ? (
            <Stack gap="xs">
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} height={84} radius="md" />
              ))}
            </Stack>
          ) : plans.length === 0 ? (
            <Paper withBorder p="xl" radius="md" ta="center">
              <Text c="dimmed" size="sm">
                尚無週期計畫，點擊右上角「新增週期計畫」開始建立。
              </Text>
            </Paper>
          ) : (
            <Stack gap="xs">
              {plans.map((plan) => {
                const acc = accountMap[plan.accountId]
                const cat = categoryMap[plan.categoryId]
                return (
                  <Card
                    key={plan.id}
                    withBorder
                    padding="sm"
                    radius="md"
                    style={{ opacity: plan.enabled ? 1 : 0.65 }}
                  >
                    <Group
                      justify="space-between"
                      align="flex-start"
                      wrap="wrap"
                      gap="sm"
                    >
                      <Stack gap={4} style={{ flex: 1, minWidth: 200 }}>
                        <Group gap={6} wrap="wrap">
                          {cat?.color && (
                            <Box
                              w={10}
                              h={10}
                              style={{
                                borderRadius: '50%',
                                backgroundColor: cat.color,
                                flexShrink: 0,
                              }}
                            />
                          )}
                          <Text fw={600} size="sm">
                            {plan.name}
                          </Text>
                          <Badge
                            size="xs"
                            variant="light"
                            color={plan.type === 'income' ? 'teal' : 'blue'}
                          >
                            {plan.type === 'income' ? '收入' : '支出'}
                          </Badge>
                          <Badge size="xs" variant="light" color="indigo">
                            {formatRRuleLabel(plan.rrule)}
                          </Badge>
                          <Badge
                            size="xs"
                            variant="outline"
                            color={plan.autoCreate ? 'teal' : 'orange'}
                          >
                            {plan.autoCreate
                              ? '自動入帳'
                              : `手動提醒 (提前 ${plan.remindBefore} 天)`}
                          </Badge>
                        </Group>

                        <Group gap={8} wrap="wrap">
                          <Text size="xs" c="dimmed">
                            下次到期：{dayjs(plan.nextDueDate).format('YYYY-MM-DD')}
                          </Text>
                          {acc && (
                            <Text size="xs" c="dimmed">
                              · {acc.name}
                            </Text>
                          )}
                          {cat && (
                            <Text size="xs" c="dimmed">
                              · {cat.name}
                            </Text>
                          )}
                        </Group>

                        {plan.description && (
                          <Text size="xs" c="dimmed" lineClamp={1}>
                            {plan.description}
                          </Text>
                        )}
                      </Stack>

                      <Group gap="sm" align="center">
                        <Text
                          fw={700}
                          size="sm"
                          c={plan.type === 'income' ? 'teal' : undefined}
                        >
                          {plan.type === 'income' ? '+' : '-'}
                          {formatCurrency(plan.amount, plan.currency)}
                        </Text>

                        <Switch
                          size="sm"
                          checked={plan.enabled}
                          onChange={(e) =>
                            handleToggleEnabled(plan, e.currentTarget.checked)
                          }
                          aria-label={`切換 ${plan.name} 啟用狀態`}
                        />

                        <Group gap={4}>
                          <Tooltip label="編輯">
                            <ActionIcon
                              size="sm"
                              variant="subtle"
                              color="blue"
                              onClick={() => {
                                setEditingPlan(plan)
                                setPlanModalOpen(true)
                              }}
                              aria-label="編輯週期計畫"
                            >
                              <IconEdit size={15} />
                            </ActionIcon>
                          </Tooltip>
                          <Tooltip label="刪除">
                            <ActionIcon
                              size="sm"
                              variant="subtle"
                              color="red"
                              onClick={() => setDeletingPlan(plan)}
                              aria-label="刪除週期計畫"
                            >
                              <IconTrash size={15} />
                            </ActionIcon>
                          </Tooltip>
                        </Group>
                      </Group>
                    </Group>
                  </Card>
                )
              })}
            </Stack>
          )}
        </Box>
      </Stack>

      <Modal
        opened={confirmingPlan !== null}
        onClose={() => setConfirmingPlan(null)}
        title="確認定期交易入帳"
        size="sm"
        centered
      >
        {confirmingPlan && (
          <ConfirmReminderModal
            key={confirmingPlan.id}
            plan={confirmingPlan}
            account={accountMap[confirmingPlan.accountId]}
            onClose={() => setConfirmingPlan(null)}
          />
        )}
      </Modal>

      <Modal
        opened={planModalOpen}
        onClose={() => {
          setPlanModalOpen(false)
          setEditingPlan(null)
        }}
        title={editingPlan ? '編輯週期計畫' : '新增週期計畫'}
        size="md"
        centered
      >
        {planModalOpen && (
          <RecurringPlanForm
            key={editingPlan?.id ?? 'new'}
            editingPlan={editingPlan}
            accounts={accounts}
            categories={categories}
            payees={payees}
            tags={tags}
            favCurrencies={userSettings?.favCurrencies ?? []}
            onClose={() => {
              setPlanModalOpen(false)
              setEditingPlan(null)
            }}
          />
        )}
      </Modal>

      <Modal
        opened={deletingPlan !== null}
        onClose={() => setDeletingPlan(null)}
        title="確認刪除週期計畫"
        size="sm"
        centered
      >
        <Stack gap="md">
          <Text size="sm">
            確定要刪除「{deletingPlan?.name}」嗎？已建立的歷史交易紀錄不會受到影響。
          </Text>
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setDeletingPlan(null)}>
              取消
            </Button>
            <Button
              color="red"
              loading={deletePlan.isPending}
              onClick={handleDeletePlan}
            >
              確定刪除
            </Button>
          </Group>
        </Stack>
      </Modal>
    </Container>
  )
}
