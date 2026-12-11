import { useMemo, useState } from 'react'
import {
  Button,
  Group,
  Modal,
  MultiSelect,
  NumberInput,
  Paper,
  SegmentedControl,
  Select,
  Stack,
  Switch,
  Text,
  Textarea,
  TextInput,
} from '@mantine/core'
import { DatePickerInput } from '@mantine/dates'
import { useForm } from '@mantine/form'
import { notifications } from '@mantine/notifications'
import dayjs from 'dayjs'
import { getCurrencyInfo, orderCurrencies } from '@/lib/currencies'
import {
  fromMinorUnits,
  getCurrencyExponent,
  toMinorUnits,
  type Account,
  type Category,
  type Payee,
  type RecurringPlan,
  type Tag,
  type TransactionType,
} from '@/lib/pocketbase'
import {
  useCreateRecurringPlan,
  useUpdateRecurringPlan,
} from '@/lib/queries'
import {
  formatRRuleLabel,
  parseRRuleToPreset,
  presetToRRule,
  validateRRule,
  type RRulePreset,
} from '@/lib/rrule'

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
        : {
            preset: 'monthly' as RRulePreset,
            intervalMonths: 2,
            customRRule: '',
          },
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

    const dueIso =
      dayjs(values.nextDueDate).format('YYYY-MM-DD') + 'T00:00:00.000Z'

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

export interface RecurringPlanModalProps extends PlanFormProps {
  opened: boolean
}

/**
 * Modal for creating or editing a recurring transaction plan.
 */
export function RecurringPlanModal({
  opened,
  editingPlan,
  accounts,
  categories,
  payees,
  tags,
  favCurrencies,
  onClose,
}: RecurringPlanModalProps) {
  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={editingPlan ? '編輯週期計畫' : '新增週期計畫'}
      size="md"
      centered
    >
      {opened && (
        <RecurringPlanForm
          key={editingPlan?.id ?? 'new'}
          editingPlan={editingPlan}
          accounts={accounts}
          categories={categories}
          payees={payees}
          tags={tags}
          favCurrencies={favCurrencies}
          onClose={onClose}
        />
      )}
    </Modal>
  )
}
