import { useMemo, useState } from 'react'
import {
  Alert,
  Button,
  Divider,
  FileInput,
  Group,
  MultiSelect,
  NumberInput,
  ScrollArea,
  SegmentedControl,
  Select,
  SimpleGrid,
  Stack,
  Text,
  Textarea,
  TextInput,
} from '@mantine/core'
import { DateTimePicker } from '@mantine/dates'
import { useForm } from '@mantine/form'
import { notifications } from '@mantine/notifications'
import { IconLink, IconPaperclip } from '@tabler/icons-react'
import { CurrencyCalculatorModal } from '@/components/CurrencyCalculatorModal'
import { getCurrencyInfo, orderCurrencies } from '@/lib/currencies'
import {
  formatCurrency,
  getCurrencyExponent,
  type Account,
  type Category,
  type Payee,
  type Tag,
  type Template,
  type Transaction,
} from '@/lib/pocketbase'
import {
  useCreatePayee,
  useCreateReimbursement,
  useCreateTransaction,
  useUpdateTransaction,
} from '@/lib/queries'
import {
  needsAccountAmount,
  toTransactionFormDefaults,
  type TransactionMode,
} from '@/lib/transaction'
import { AccountAmountField } from './AccountAmountField'
import { ExistingAttachmentsList } from './ExistingAttachmentsList'
import { PayeeCreatableSelect } from './PayeeCreatableSelect'

type CalcTarget = 'from' | 'to' | null

export interface TransactionFormProps {
  onClose: () => void
  initialMode: TransactionMode
  initialTemplate: Template | null
  initialCategory: Category | null
  editingTransaction: Transaction | null
  reimbursementFor: Transaction | null
  enabledAccounts: Account[]
  enabledCategories: Category[]
  enabledTags: Tag[]
  enabledPayees: Payee[]
  allAccounts: Account[]
  favCurrencies: string[]
}

/**
 * Form body for creating/editing transactions, transfers, and reimbursements.
 */
export function TransactionForm({
  onClose,
  initialMode,
  initialTemplate,
  initialCategory,
  editingTransaction,
  reimbursementFor,
  enabledAccounts,
  enabledCategories,
  enabledTags,
  enabledPayees,
  allAccounts,
  favCurrencies,
}: TransactionFormProps) {
  const createTransaction = useCreateTransaction()
  const updateTransaction = useUpdateTransaction()
  const createReimbursement = useCreateReimbursement()
  const createPayee = useCreatePayee()

  const isEditing = Boolean(editingTransaction)
  const isReimbursement = Boolean(reimbursementFor)

  const defaultAccount = enabledAccounts[0]
  const defaultCurrency =
    favCurrencies[0] || defaultAccount?.currency || 'HKD'

  const sourceTx = editingTransaction ?? reimbursementFor
  const sourceAccountCurrency = useMemo(
    () =>
      allAccounts.find((a) => a.id === sourceTx?.accountId)?.currency ??
      undefined,
    [allAccounts, sourceTx?.accountId],
  )

  const defaults = useMemo(
    () =>
      toTransactionFormDefaults({
        mode: initialMode,
        template: initialTemplate,
        category: initialCategory,
        transaction: editingTransaction,
        reimbursementFor,
        accountCurrency: sourceAccountCurrency,
        defaultCurrency,
        defaultAccountId: defaultAccount?.id ?? '',
      }),
    [
      initialMode,
      initialTemplate,
      initialCategory,
      editingTransaction,
      reimbursementFor,
      sourceAccountCurrency,
      defaultCurrency,
      defaultAccount?.id,
    ],
  )

  const selectableAccounts = useMemo(() => {
    if (!editingTransaction?.accountId) return enabledAccounts
    const hasCurrent = enabledAccounts.some(
      (a) => a.id === editingTransaction.accountId,
    )
    if (hasCurrent) return enabledAccounts
    const current = allAccounts.find(
      (a) => a.id === editingTransaction.accountId,
    )
    return current ? [current, ...enabledAccounts] : enabledAccounts
  }, [enabledAccounts, allAccounts, editingTransaction])

  const form = useForm<{
    mode: TransactionMode
    amountMajor: number | string
    currency: string
    accountId: string
    toAccountId: string
    accountAmountMajor: number | string
    toAccountAmountMajor: number | string
    categoryId: string
    payeeId: string
    tagIds: string[]
    date: Date | string | null
    name: string
    description: string
    attachments: File[]
    removedAttachments: string[]
  }>({
    initialValues: {
      mode: defaults.mode,
      amountMajor: defaults.amountMajor,
      currency: defaults.currency,
      accountId: defaults.accountId,
      toAccountId:
        defaults.toAccountId ||
        (enabledAccounts.find((a) => a.id !== defaults.accountId)?.id ?? ''),
      accountAmountMajor: defaults.accountAmountMajor,
      toAccountAmountMajor: defaults.toAccountAmountMajor,
      categoryId: defaults.categoryId,
      payeeId: defaults.payeeId,
      tagIds: defaults.tagIds,
      date: editingTransaction?.date
        ? new Date(editingTransaction.date)
        : new Date(),
      name: defaults.name,
      description: defaults.description,
      attachments: [],
      removedAttachments: [],
    },
    validate: {
      amountMajor: (val) => {
        const num = typeof val === 'number' ? val : Number(val) || 0
        return num <= 0 ? '請輸入大於 0 的金額' : null
      },
      accountId: (val) => (!val ? '請選擇帳戶' : null),
      accountAmountMajor: (val, values) => {
        const acc = selectableAccounts.find((a) => a.id === values.accountId)
        if (!acc || !needsAccountAmount(values.currency, acc.currency)) {
          return null
        }
        const num = typeof val === 'number' ? val : Number(val) || 0
        return num <= 0 ? `請輸入折算後的 ${acc.currency} 帳戶金額` : null
      },
      toAccountId: (val, values) => {
        if (values.mode !== 'transfer') return null
        if (!val) return '請選擇轉入帳戶'
        if (val === values.accountId) return '轉出與轉入帳戶不能相同'
        return null
      },
      toAccountAmountMajor: (val, values) => {
        if (values.mode !== 'transfer') return null
        const toAcc = selectableAccounts.find(
          (a) => a.id === values.toAccountId,
        )
        if (!toAcc || !needsAccountAmount(values.currency, toAcc.currency)) {
          return null
        }
        const num = typeof val === 'number' ? val : Number(val) || 0
        return num <= 0
          ? `請輸入折算後的 ${toAcc.currency} 轉入帳戶金額`
          : null
      },
      attachments: (val, values) => {
        const existingRemaining =
          (editingTransaction?.attachments.length ?? 0) -
          values.removedAttachments.length
        return existingRemaining + val.length > 5
          ? '最多只能保留 5 個附件'
          : null
      },
    },
  })

  const [calcTarget, setCalcTarget] = useState<CalcTarget>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const selectedAccount = useMemo(
    () => selectableAccounts.find((a) => a.id === form.values.accountId),
    [selectableAccounts, form.values.accountId],
  )
  const selectedToAccount = useMemo(
    () => selectableAccounts.find((a) => a.id === form.values.toAccountId),
    [selectableAccounts, form.values.toAccountId],
  )

  const showFromAccountAmount = needsAccountAmount(
    form.values.currency,
    selectedAccount?.currency,
  )
  const showToAccountAmount =
    form.values.mode === 'transfer' &&
    needsAccountAmount(form.values.currency, selectedToAccount?.currency)

  const currencyOptions = useMemo(() => {
    const ordered = orderCurrencies(favCurrencies, [
      form.values.currency,
      selectedAccount?.currency ?? '',
      selectedToAccount?.currency ?? '',
    ])
    return ordered.map((c) => ({
      value: c.code,
      label: c.name,
    }))
  }, [
    favCurrencies,
    form.values.currency,
    selectedAccount?.currency,
    selectedToAccount?.currency,
  ])

  const accountOptions = useMemo(
    () =>
      selectableAccounts.map((a) => ({
        value: a.id,
        label: `${a.name} (${a.currency})`,
      })),
    [selectableAccounts],
  )

  const categoryOptions = useMemo(
    () =>
      enabledCategories.map((c) => ({
        value: c.id,
        label: c.name,
      })),
    [enabledCategories],
  )

  const tagOptions = useMemo(
    () =>
      enabledTags.map((t) => ({
        value: t.id,
        label: t.name,
      })),
    [enabledTags],
  )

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
    const submitToAccountAmount =
      typeof values.toAccountAmountMajor === 'number'
        ? values.toAccountAmountMajor
        : Number(values.toAccountAmountMajor) || 0

    if (!selectedAccount) {
      setErrorMsg('請選擇帳戶')
      return
    }

    const isoDate =
      values.date instanceof Date
        ? values.date.toISOString()
        : values.date
          ? new Date(values.date).toISOString()
          : new Date().toISOString()

    try {
      if (editingTransaction) {
        await updateTransaction.mutateAsync({
          id: editingTransaction.id,
          input: {
            type: values.mode === 'income' ? 'income' : 'expense',
            amountMajor: submitAmount,
            currency: values.currency,
            accountId: selectedAccount.id,
            accountCurrency: selectedAccount.currency,
            accountAmountMajor: submitAccountAmount,
            date: isoDate,
            categoryId: values.categoryId,
            payeeId: values.payeeId,
            tagIds: values.tagIds,
            name: values.name,
            description: values.description,
          },
          attachments: values.attachments,
          removedAttachments: values.removedAttachments,
          preserveGroupIds: {
            transferGroupId: editingTransaction.transferGroupId,
            transactionGroupId: editingTransaction.transactionGroupId,
            recurringPlanId: editingTransaction.recurringPlanId,
          },
        })
        notifications.show({
          title: '已更新',
          message: '已更新交易紀錄',
          color: 'teal',
        })
        onClose()
        return
      }

      if (reimbursementFor) {
        await createReimbursement.mutateAsync({
          originalTx: reimbursementFor,
          input: {
            amountMajor: submitAmount,
            currency: values.currency,
            accountId: selectedAccount.id,
            accountCurrency: selectedAccount.currency,
            accountAmountMajor: submitAccountAmount,
            date: isoDate,
            categoryId: values.categoryId,
            payeeId: values.payeeId,
            tagIds: values.tagIds,
            name: values.name,
            description: values.description,
          },
          attachments: values.attachments,
        })
        notifications.show({
          title: '已建立還款',
          message: '已建立關聯還款紀錄',
          color: 'teal',
        })
        onClose()
        return
      }

      if (values.mode === 'transfer' && selectedToAccount) {
        await createTransaction.mutateAsync({
          kind: 'transfer',
          input: {
            fromAccountId: selectedAccount.id,
            fromAccountCurrency: selectedAccount.currency,
            toAccountId: selectedToAccount.id,
            toAccountCurrency: selectedToAccount.currency,
            amountMajor: submitAmount,
            currency: values.currency,
            fromAccountAmountMajor: submitAccountAmount,
            toAccountAmountMajor: submitToAccountAmount,
            date: isoDate,
            categoryId: values.categoryId,
            payeeId: values.payeeId,
            tagIds: values.tagIds,
            name:
              values.name ||
              `轉帳：${selectedAccount.name} → ${selectedToAccount.name}`,
            description: values.description,
          },
          attachments: values.attachments,
        })
      } else {
        await createTransaction.mutateAsync({
          kind: 'single',
          input: {
            type: values.mode === 'income' ? 'income' : 'expense',
            amountMajor: submitAmount,
            currency: values.currency,
            accountId: selectedAccount.id,
            accountCurrency: selectedAccount.currency,
            accountAmountMajor: submitAccountAmount,
            date: isoDate,
            categoryId: values.categoryId,
            payeeId: values.payeeId,
            tagIds: values.tagIds,
            name: values.name,
            description: values.description,
          },
          attachments: values.attachments,
        })
      }

      notifications.show({
        title: '已儲存',
        message:
          values.mode === 'transfer' ? '已建立轉帳紀錄' : '已建立交易紀錄',
        color: 'teal',
      })
      onClose()
    } catch (err) {
      const msg = err instanceof Error ? err.message : '儲存失敗，請稍後再試'
      setErrorMsg(msg)
      notifications.show({
        title: '儲存失敗',
        message: msg,
        color: 'red',
      })
    }
  }

  const calcToCurrency =
    calcTarget === 'to'
      ? selectedToAccount?.currency
      : selectedAccount?.currency

  const isSubmitting =
    createTransaction.isPending ||
    updateTransaction.isPending ||
    createReimbursement.isPending

  const toggleRemoveAttachment = (filename: string) => {
    const prev = form.values.removedAttachments
    form.setFieldValue(
      'removedAttachments',
      prev.includes(filename)
        ? prev.filter((f) => f !== filename)
        : [...prev, filename],
    )
  }

  const modeColor =
    form.values.mode === 'income'
      ? 'teal'
      : form.values.mode === 'transfer'
        ? 'blue'
        : 'red'

  return (
    <>
      <form
        onSubmit={form.onSubmit(handleSubmit)}
        style={{
          display: 'flex',
          flexDirection: 'column',
          flex: 1,
          minHeight: 0,
        }}
      >
        {(reimbursementFor || !isReimbursement) && (
          <Stack
            gap="xs"
            px="md"
            py="sm"
            style={{
              flexShrink: 0,
              borderBottom: '1px solid var(--mantine-color-default-border)',
            }}
          >
            {reimbursementFor && (
              <Alert
                variant="light"
                color="teal"
                icon={<IconLink size={16} />}
                title="關聯原始支出"
              >
                <Text size="xs">
                  {reimbursementFor.name || '未命名交易'}（
                  {formatCurrency(
                    reimbursementFor.amount,
                    reimbursementFor.currency,
                  )}
                  ）
                </Text>
              </Alert>
            )}

            {!isReimbursement && (
              <SegmentedControl
                fullWidth
                color={modeColor}
                value={form.values.mode}
                onChange={(val) =>
                  form.setFieldValue('mode', val as TransactionMode)
                }
                data={
                  isEditing
                    ? [
                        { label: '支出', value: 'expense' },
                        { label: '收入', value: 'income' },
                      ]
                    : [
                        { label: '支出', value: 'expense' },
                        { label: '收入', value: 'income' },
                        { label: '轉帳', value: 'transfer' },
                      ]
                }
              />
            )}
          </Stack>
        )}

        <ScrollArea.Autosize
          style={{ flex: 1, minHeight: 0 }}
          type="auto"
          scrollbarSize={6}
          offsetScrollbars
        >
          <Stack gap="sm" px="md" py="sm">
            <Group align="flex-end" gap="xs" wrap="nowrap">
              <Select
                label="貨幣"
                data={currencyOptions}
                {...form.getInputProps('currency')}
                onChange={(val) => {
                  if (val) form.setFieldValue('currency', val)
                }}
                searchable
                w={150}
              />
              <NumberInput
                label="金額"
                placeholder="0.00"
                required
                data-autofocus
                min={0}
                decimalScale={getCurrencyExponent(form.values.currency)}
                leftSection={
                  <Text size="xs" c="dimmed">
                    {getCurrencyInfo(form.values.currency).symbol}
                  </Text>
                }
                hideControls
                styles={{
                  input: {
                    fontWeight: 600,
                    fontVariantNumeric: 'tabular-nums',
                  },
                }}
                style={{ flex: 1 }}
                {...form.getInputProps('amountMajor')}
              />
            </Group>

            {form.values.mode === 'transfer' ? (
              <>
                <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="sm">
                  <Select
                    label="轉出帳戶"
                    placeholder="選擇帳戶"
                    required
                    data={accountOptions}
                    {...form.getInputProps('accountId')}
                    onChange={(val) => {
                      form.setFieldValue('accountId', val ?? '')
                      form.setFieldValue('accountAmountMajor', '')
                    }}
                    searchable
                  />

                  <Select
                    label="轉入帳戶"
                    placeholder="選擇轉入帳戶"
                    required
                    data={accountOptions.filter(
                      (a) => a.value !== form.values.accountId,
                    )}
                    {...form.getInputProps('toAccountId')}
                    onChange={(val) => {
                      form.setFieldValue('toAccountId', val ?? '')
                      form.setFieldValue('toAccountAmountMajor', '')
                    }}
                    searchable
                  />
                </SimpleGrid>

                {showFromAccountAmount && selectedAccount && (
                  <AccountAmountField
                    label={`轉出帳戶折算金額 (${selectedAccount.currency})`}
                    currency={selectedAccount.currency}
                    onOpenCalculator={() => setCalcTarget('from')}
                    {...form.getInputProps('accountAmountMajor')}
                  />
                )}

                {showToAccountAmount && selectedToAccount && (
                  <AccountAmountField
                    label={`轉入帳戶折算金額 (${selectedToAccount.currency})`}
                    currency={selectedToAccount.currency}
                    onOpenCalculator={() => setCalcTarget('to')}
                    {...form.getInputProps('toAccountAmountMajor')}
                  />
                )}

                <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="sm">
                  <Select
                    label="分類"
                    placeholder="選擇分類"
                    data={categoryOptions}
                    {...form.getInputProps('categoryId')}
                    value={form.values.categoryId || null}
                    onChange={(val) =>
                      form.setFieldValue('categoryId', val ?? '')
                    }
                    searchable
                    clearable
                  />

                  <DateTimePicker
                    label="日期與時間"
                    valueFormat="YYYY-MM-DD HH:mm"
                    required
                    {...form.getInputProps('date')}
                  />
                </SimpleGrid>
              </>
            ) : (
              <>
                <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="sm">
                  <Select
                    label="帳戶"
                    placeholder="選擇帳戶"
                    required
                    data={accountOptions}
                    {...form.getInputProps('accountId')}
                    onChange={(val) => {
                      form.setFieldValue('accountId', val ?? '')
                      form.setFieldValue('accountAmountMajor', '')
                    }}
                    searchable
                  />

                  <Select
                    label="分類"
                    placeholder="選擇分類"
                    data={categoryOptions}
                    {...form.getInputProps('categoryId')}
                    value={form.values.categoryId || null}
                    onChange={(val) =>
                      form.setFieldValue('categoryId', val ?? '')
                    }
                    searchable
                    clearable
                  />
                </SimpleGrid>

                {showFromAccountAmount && selectedAccount && (
                  <AccountAmountField
                    label={`帳戶折算金額 (${selectedAccount.currency})`}
                    currency={selectedAccount.currency}
                    onOpenCalculator={() => setCalcTarget('from')}
                    {...form.getInputProps('accountAmountMajor')}
                  />
                )}

                <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="sm">
                  <PayeeCreatableSelect
                    payees={enabledPayees}
                    value={form.values.payeeId}
                    onChange={(val) => form.setFieldValue('payeeId', val)}
                    onCreate={(payeeName) => createPayee.mutateAsync(payeeName)}
                    creating={createPayee.isPending}
                  />

                  <DateTimePicker
                    label="日期與時間"
                    valueFormat="YYYY-MM-DD HH:mm"
                    required
                    {...form.getInputProps('date')}
                  />
                </SimpleGrid>
              </>
            )}

            <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="sm">
              <TextInput
                label="名稱"
                placeholder="例如：午餐、交通費"
                {...form.getInputProps('name')}
              />

              <MultiSelect
                label="標籤"
                placeholder="選擇標籤"
                data={tagOptions}
                searchable
                clearable
                {...form.getInputProps('tagIds')}
              />
            </SimpleGrid>

            <Divider label="補充說明與附件" labelPosition="left" mt={4} />

            <Textarea
              label="備註"
              placeholder="選填詳細說明"
              autosize
              minRows={2}
              maxRows={4}
              {...form.getInputProps('description')}
            />

            {editingTransaction && (
              <ExistingAttachmentsList
                transaction={editingTransaction}
                removedAttachments={form.values.removedAttachments}
                onToggleRemove={toggleRemoveAttachment}
              />
            )}

            <FileInput
              label={editingTransaction ? '新增附件' : '附件'}
              placeholder="選擇圖片或 PDF（最多 5 個）"
              multiple
              clearable
              leftSection={<IconPaperclip size={16} />}
              accept="image/jpeg,image/png,image/webp,image/gif,application/pdf"
              {...form.getInputProps('attachments')}
            />

            {errorMsg && (
              <Text c="red" size="sm">
                {errorMsg}
              </Text>
            )}
          </Stack>
        </ScrollArea.Autosize>

        <Group
          justify="flex-end"
          px="md"
          py="sm"
          style={{
            flexShrink: 0,
            borderTop: '1px solid var(--mantine-color-default-border)',
          }}
        >
          <Button variant="default" onClick={onClose}>
            取消
          </Button>
          <Button type="submit" loading={isSubmitting}>
            儲存
          </Button>
        </Group>
      </form>

      <CurrencyCalculatorModal
        opened={calcTarget !== null}
        onClose={() => setCalcTarget(null)}
        initialFromCurrency={form.values.currency}
        initialToCurrency={calcToCurrency}
        initialAmount={numericAmount > 0 ? numericAmount : undefined}
        onApply={(converted) => {
          form.setFieldValue(
            calcTarget === 'to' ? 'toAccountAmountMajor' : 'accountAmountMajor',
            converted,
          )
        }}
      />
    </>
  )
}
