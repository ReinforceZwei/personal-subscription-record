import { useMemo, useState } from 'react'
import {
  ActionIcon,
  Alert,
  Anchor,
  Badge,
  Button,
  Combobox,
  FileInput,
  Group,
  Image,
  InputBase,
  Modal,
  MultiSelect,
  NumberInput,
  Paper,
  SegmentedControl,
  Select,
  Stack,
  Text,
  Textarea,
  TextInput,
  Tooltip,
  useCombobox,
} from '@mantine/core'
import { DateTimePicker } from '@mantine/dates'
import { notifications } from '@mantine/notifications'
import {
  IconArrowBackUp,
  IconCalculator,
  IconExternalLink,
  IconFileText,
  IconLink,
  IconPaperclip,
  IconPlus,
  IconTrash,
} from '@tabler/icons-react'
import { getCurrencyInfo, orderCurrencies } from '@/lib/currencies'
import {
  formatCurrency,
  getCurrencyExponent,
  pb,
  type Account,
  type Category,
  type Payee,
  type Tag,
  type Template,
  type Transaction,
} from '@/lib/pocketbase'
import {
  useAccounts,
  useCategories,
  useCreatePayee,
  useCreateReimbursement,
  useCreateTransaction,
  usePayees,
  useTags,
  useUpdateTransaction,
  useUserSettings,
} from '@/lib/queries'
import {
  needsAccountAmount,
  toTransactionFormDefaults,
  type TransactionMode,
} from '@/lib/transaction'
import { CurrencyCalculatorModal } from './CurrencyCalculatorModal'

export interface TransactionModalProps {
  opened: boolean
  onClose: () => void
  initialMode?: TransactionMode
  initialTemplate?: Template | null
  initialCategory?: Category | null
  editingTransaction?: Transaction | null
  reimbursementFor?: Transaction | null
}

interface PayeeCreatableSelectProps {
  payees: Payee[]
  value: string
  onChange: (payeeId: string) => void
  onCreate: (name: string) => Promise<Payee>
  creating: boolean
}

function PayeeCreatableSelect({
  payees,
  value,
  onChange,
  onCreate,
  creating,
}: PayeeCreatableSelectProps) {
  const combobox = useCombobox({
    onDropdownClose: () => combobox.resetSelectedOption(),
  })

  const selectedPayee = payees.find((p) => p.id === value)
  const [search, setSearch] = useState('')
  const [isEditing, setIsEditing] = useState(false)

  const displayValue = isEditing ? search : (selectedPayee?.name ?? '')
  const trimmedSearch = search.trim()
  const exactMatch = payees.some(
    (p) => p.name.toLowerCase() === trimmedSearch.toLowerCase(),
  )

  const filtered = payees.filter((p) =>
    p.name.toLowerCase().includes(trimmedSearch.toLowerCase()),
  )

  return (
    <Combobox
      store={combobox}
      withinPortal={false}
      onOptionSubmit={async (val) => {
        if (val === '$create') {
          if (!trimmedSearch || creating) return
          try {
            const created = await onCreate(trimmedSearch)
            onChange(created.id)
            setIsEditing(false)
            setSearch('')
            combobox.closeDropdown()
          } catch {
            notifications.show({
              title: '新增對象失敗',
              message: '無法建立交易對象，請稍後再試。',
              color: 'red',
            })
          }
        } else {
          onChange(val)
          setIsEditing(false)
          setSearch('')
          combobox.closeDropdown()
        }
      }}
    >
      <Combobox.Target>
        <InputBase
          label="交易對象"
          placeholder="搜尋或新增交易對象"
          rightSection={
            value ? (
              <ActionIcon
                size="xs"
                variant="subtle"
                color="gray"
                aria-label="清除交易對象"
                onClick={(e) => {
                  e.stopPropagation()
                  onChange('')
                  setSearch('')
                  setIsEditing(false)
                }}
              >
                ×
              </ActionIcon>
            ) : (
              <Combobox.Chevron />
            )
          }
          value={displayValue}
          onChange={(event) => {
            combobox.openDropdown()
            combobox.updateSelectedOptionIndex()
            setIsEditing(true)
            setSearch(event.currentTarget.value)
            if (event.currentTarget.value === '') {
              onChange('')
            }
          }}
          onClick={() => {
            setIsEditing(true)
            setSearch(selectedPayee?.name ?? '')
            combobox.openDropdown()
          }}
          onFocus={() => {
            setIsEditing(true)
            setSearch(selectedPayee?.name ?? '')
            combobox.openDropdown()
          }}
          onBlur={() => {
            combobox.closeDropdown()
            setIsEditing(false)
          }}
        />
      </Combobox.Target>

      <Combobox.Dropdown>
        <Combobox.Options mah={200} style={{ overflowY: 'auto' }}>
          {filtered.map((item) => (
            <Combobox.Option value={item.id} key={item.id}>
              {item.name}
            </Combobox.Option>
          ))}
          {!exactMatch && trimmedSearch.length > 0 && (
            <Combobox.Option value="$create" disabled={creating}>
              <Group gap={6}>
                <IconPlus size={14} />
                <Text size="sm">新增「{trimmedSearch}」</Text>
              </Group>
            </Combobox.Option>
          )}
          {filtered.length === 0 && trimmedSearch.length === 0 && (
            <Combobox.Empty>無交易對象</Combobox.Empty>
          )}
        </Combobox.Options>
      </Combobox.Dropdown>
    </Combobox>
  )
}

type CalcTarget = 'from' | 'to' | null

interface TransactionFormProps {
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

function isImageAttachment(filename: string): boolean {
  return /\.(jpe?g|png|webp|gif)$/i.test(filename)
}

function TransactionForm({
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

  const [mode, setMode] = useState<TransactionMode>(defaults.mode)
  const [amountMajor, setAmountMajor] = useState<number | string>(
    defaults.amountMajor,
  )
  const [currency, setCurrency] = useState(defaults.currency)
  const [accountId, setAccountId] = useState(defaults.accountId)
  const [toAccountId, setToAccountId] = useState(
    () =>
      defaults.toAccountId ||
      (enabledAccounts.find((a) => a.id !== defaults.accountId)?.id ?? ''),
  )
  const [accountAmountMajor, setAccountAmountMajor] = useState<number | string>(
    defaults.accountAmountMajor,
  )
  const [toAccountAmountMajor, setToAccountAmountMajor] = useState<
    number | string
  >(defaults.toAccountAmountMajor)
  const [categoryId, setCategoryId] = useState(defaults.categoryId)
  const [payeeId, setPayeeId] = useState(defaults.payeeId)
  const [tagIds, setTagIds] = useState<string[]>(defaults.tagIds)
  const [date, setDate] = useState<Date | string | null>(() =>
    editingTransaction?.date ? new Date(editingTransaction.date) : new Date(),
  )
  const [name, setName] = useState(defaults.name)
  const [description, setDescription] = useState(defaults.description)
  const [attachments, setAttachments] = useState<File[]>([])
  const [removedAttachments, setRemovedAttachments] = useState<string[]>([])
  const [calcTarget, setCalcTarget] = useState<CalcTarget>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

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

  const selectedAccount = useMemo(
    () => selectableAccounts.find((a) => a.id === accountId),
    [selectableAccounts, accountId],
  )
  const selectedToAccount = useMemo(
    () => selectableAccounts.find((a) => a.id === toAccountId),
    [selectableAccounts, toAccountId],
  )

  const showFromAccountAmount = needsAccountAmount(
    currency,
    selectedAccount?.currency,
  )
  const showToAccountAmount =
    mode === 'transfer' &&
    needsAccountAmount(currency, selectedToAccount?.currency)

  const currencyOptions = useMemo(() => {
    const ordered = orderCurrencies(favCurrencies, [
      currency,
      selectedAccount?.currency ?? '',
      selectedToAccount?.currency ?? '',
    ])
    return ordered.map((c) => ({
      value: c.code,
      label: c.name,
    }))
  }, [
    favCurrencies,
    currency,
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
    typeof amountMajor === 'number' ? amountMajor : Number(amountMajor) || 0
  const numericAccountAmount =
    typeof accountAmountMajor === 'number'
      ? accountAmountMajor
      : Number(accountAmountMajor) || 0
  const numericToAccountAmount =
    typeof toAccountAmountMajor === 'number'
      ? toAccountAmountMajor
      : Number(toAccountAmountMajor) || 0

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg(null)

    if (numericAmount <= 0) {
      setErrorMsg('請輸入大於 0 的金額')
      return
    }
    if (!selectedAccount) {
      setErrorMsg('請選擇帳戶')
      return
    }
    if (showFromAccountAmount && numericAccountAmount <= 0) {
      setErrorMsg(`請輸入折算後的 ${selectedAccount.currency} 帳戶金額`)
      return
    }
    if (mode === 'transfer') {
      if (!selectedToAccount) {
        setErrorMsg('請選擇轉入帳戶')
        return
      }
      if (selectedToAccount.id === selectedAccount.id) {
        setErrorMsg('轉出與轉入帳戶不能相同')
        return
      }
      if (showToAccountAmount && numericToAccountAmount <= 0) {
        setErrorMsg(
          `請輸入折算後的 ${selectedToAccount.currency} 轉入帳戶金額`,
        )
        return
      }
    }
    const existingRemaining =
      (editingTransaction?.attachments.length ?? 0) - removedAttachments.length
    if (existingRemaining + attachments.length > 5) {
      setErrorMsg('最多只能保留 5 個附件')
      return
    }

    const isoDate =
      date instanceof Date
        ? date.toISOString()
        : date
          ? new Date(date).toISOString()
          : new Date().toISOString()

    try {
      if (editingTransaction) {
        await updateTransaction.mutateAsync({
          id: editingTransaction.id,
          input: {
            type: mode === 'income' ? 'income' : 'expense',
            amountMajor: numericAmount,
            currency,
            accountId: selectedAccount.id,
            accountCurrency: selectedAccount.currency,
            accountAmountMajor: numericAccountAmount,
            date: isoDate,
            categoryId,
            payeeId,
            tagIds,
            name,
            description,
          },
          attachments,
          removedAttachments,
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
            amountMajor: numericAmount,
            currency,
            accountId: selectedAccount.id,
            accountCurrency: selectedAccount.currency,
            accountAmountMajor: numericAccountAmount,
            date: isoDate,
            categoryId,
            payeeId,
            tagIds,
            name,
            description,
          },
          attachments,
        })
        notifications.show({
          title: '已建立還款',
          message: '已建立關聯還款紀錄',
          color: 'teal',
        })
        onClose()
        return
      }

      if (mode === 'transfer' && selectedToAccount) {
        await createTransaction.mutateAsync({
          kind: 'transfer',
          input: {
            fromAccountId: selectedAccount.id,
            fromAccountCurrency: selectedAccount.currency,
            toAccountId: selectedToAccount.id,
            toAccountCurrency: selectedToAccount.currency,
            amountMajor: numericAmount,
            currency,
            fromAccountAmountMajor: numericAccountAmount,
            toAccountAmountMajor: numericToAccountAmount,
            date: isoDate,
            categoryId,
            payeeId,
            tagIds,
            name:
              name ||
              `轉帳：${selectedAccount.name} → ${selectedToAccount.name}`,
            description,
          },
          attachments,
        })
      } else {
        await createTransaction.mutateAsync({
          kind: 'single',
          input: {
            type: mode === 'income' ? 'income' : 'expense',
            amountMajor: numericAmount,
            currency,
            accountId: selectedAccount.id,
            accountCurrency: selectedAccount.currency,
            accountAmountMajor: numericAccountAmount,
            date: isoDate,
            categoryId,
            payeeId,
            tagIds,
            name,
            description,
          },
          attachments,
        })
      }

      notifications.show({
        title: '已儲存',
        message: mode === 'transfer' ? '已建立轉帳紀錄' : '已建立交易紀錄',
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

  const existingAttachments = editingTransaction?.attachments ?? []
  const isSubmitting =
    createTransaction.isPending ||
    updateTransaction.isPending ||
    createReimbursement.isPending

  const toggleRemoveAttachment = (filename: string) => {
    setRemovedAttachments((prev) =>
      prev.includes(filename)
        ? prev.filter((f) => f !== filename)
        : [...prev, filename],
    )
  }

  return (
    <>
      <form onSubmit={handleSubmit}>
        <Stack gap="sm">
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
              value={mode}
              onChange={(val) => setMode(val as TransactionMode)}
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

          <Group align="flex-end" gap="xs" wrap="nowrap">
            <Select
              label="貨幣"
              data={currencyOptions}
              value={currency}
              onChange={(val) => {
                if (val) setCurrency(val)
              }}
              searchable
              style={{ width: 150 }}
            />
            <NumberInput
              label="金額"
              placeholder="0.00"
              required
              value={amountMajor}
              onChange={setAmountMajor}
              min={0}
              decimalScale={getCurrencyExponent(currency)}
              leftSection={
                <Text size="xs" c="dimmed">
                  {getCurrencyInfo(currency).symbol}
                </Text>
              }
              hideControls
              style={{ flex: 1 }}
            />
          </Group>

          <Select
            label={mode === 'transfer' ? '轉出帳戶' : '帳戶'}
            placeholder="選擇帳戶"
            required
            data={accountOptions}
            value={accountId}
            onChange={(val) => {
              const next = val ?? ''
              setAccountId(next)
              setAccountAmountMajor('')
            }}
            searchable
          />

          {showFromAccountAmount && selectedAccount && (
            <Group align="flex-end" gap="xs" wrap="nowrap">
              <NumberInput
                label={`${mode === 'transfer' ? '轉出' : ''}帳戶折算金額 (${selectedAccount.currency})`}
                placeholder="0.00"
                required
                value={accountAmountMajor}
                onChange={setAccountAmountMajor}
                min={0}
                decimalScale={getCurrencyExponent(selectedAccount.currency)}
                leftSection={
                  <Text size="xs" c="dimmed">
                    {getCurrencyInfo(selectedAccount.currency).symbol}
                  </Text>
                }
                hideControls
                style={{ flex: 1 }}
              />
              <Tooltip label="開啟匯率計算機">
                <ActionIcon
                  variant="light"
                  size={36}
                  onClick={() => setCalcTarget('from')}
                  aria-label="開啟匯率計算機"
                >
                  <IconCalculator size={18} />
                </ActionIcon>
              </Tooltip>
            </Group>
          )}

          {mode === 'transfer' && (
            <>
              <Select
                label="轉入帳戶"
                placeholder="選擇轉入帳戶"
                required
                data={accountOptions.filter((a) => a.value !== accountId)}
                value={toAccountId}
                onChange={(val) => {
                  setToAccountId(val ?? '')
                  setToAccountAmountMajor('')
                }}
                searchable
              />

              {showToAccountAmount && selectedToAccount && (
                <Group align="flex-end" gap="xs" wrap="nowrap">
                  <NumberInput
                    label={`轉入帳戶折算金額 (${selectedToAccount.currency})`}
                    placeholder="0.00"
                    required
                    value={toAccountAmountMajor}
                    onChange={setToAccountAmountMajor}
                    min={0}
                    decimalScale={getCurrencyExponent(
                      selectedToAccount.currency,
                    )}
                    leftSection={
                      <Text size="xs" c="dimmed">
                        {getCurrencyInfo(selectedToAccount.currency).symbol}
                      </Text>
                    }
                    hideControls
                    style={{ flex: 1 }}
                  />
                  <Tooltip label="開啟匯率計算機">
                    <ActionIcon
                      variant="light"
                      size={36}
                      onClick={() => setCalcTarget('to')}
                      aria-label="開啟匯率計算機"
                    >
                      <IconCalculator size={18} />
                    </ActionIcon>
                  </Tooltip>
                </Group>
              )}
            </>
          )}

          <Select
            label="分類"
            placeholder="選擇分類"
            data={categoryOptions}
            value={categoryId || null}
            onChange={(val) => setCategoryId(val ?? '')}
            searchable
            clearable
          />

          {mode !== 'transfer' && (
            <PayeeCreatableSelect
              payees={enabledPayees}
              value={payeeId}
              onChange={setPayeeId}
              onCreate={(payeeName) => createPayee.mutateAsync(payeeName)}
              creating={createPayee.isPending}
            />
          )}

          <MultiSelect
            label="標籤"
            placeholder="選擇標籤"
            data={tagOptions}
            value={tagIds}
            onChange={setTagIds}
            searchable
            clearable
          />

          <DateTimePicker
            label="日期與時間"
            value={date}
            onChange={setDate}
            valueFormat="YYYY-MM-DD HH:mm"
            required
          />

          <TextInput
            label="名稱"
            placeholder="例如：午餐、交通費"
            value={name}
            onChange={(e) => setName(e.currentTarget.value)}
          />

          <Textarea
            label="備註"
            placeholder="選填詳細說明"
            autosize
            minRows={2}
            maxRows={4}
            value={description}
            onChange={(e) => setDescription(e.currentTarget.value)}
          />

          {editingTransaction && existingAttachments.length > 0 && (
            <Stack gap={6}>
              <Text size="sm" fw={500}>
                現有附件
              </Text>
              {existingAttachments.map((filename) => {
                const isRemoved = removedAttachments.includes(filename)
                const fileUrl = pb.files.getURL(editingTransaction, filename)
                return (
                  <Paper
                    key={filename}
                    withBorder
                    p="xs"
                    radius="sm"
                    style={{ opacity: isRemoved ? 0.5 : 1 }}
                  >
                    <Group justify="space-between" wrap="nowrap" gap="xs">
                      <Group gap="xs" wrap="nowrap" style={{ minWidth: 0 }}>
                        {isImageAttachment(filename) ? (
                          <Image
                            src={fileUrl}
                            alt={filename}
                            w={36}
                            h={36}
                            radius="xs"
                            fit="cover"
                          />
                        ) : (
                          <IconFileText size={20} />
                        )}
                        <Anchor
                          href={fileUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          size="xs"
                          truncate
                          td={isRemoved ? 'line-through' : undefined}
                        >
                          {filename}{' '}
                          <IconExternalLink
                            size={12}
                            style={{ verticalAlign: 'middle' }}
                          />
                        </Anchor>
                      </Group>
                      <Group gap={4}>
                        {isRemoved && (
                          <Badge size="xs" color="red" variant="light">
                            將移除
                          </Badge>
                        )}
                        <Tooltip label={isRemoved ? '復原附件' : '移除附件'}>
                          <ActionIcon
                            size="sm"
                            variant="subtle"
                            color={isRemoved ? 'blue' : 'red'}
                            onClick={() => toggleRemoveAttachment(filename)}
                            aria-label={isRemoved ? '復原附件' : '移除附件'}
                          >
                            {isRemoved ? (
                              <IconArrowBackUp size={15} />
                            ) : (
                              <IconTrash size={15} />
                            )}
                          </ActionIcon>
                        </Tooltip>
                      </Group>
                    </Group>
                  </Paper>
                )
              })}
            </Stack>
          )}

          <FileInput
            label={editingTransaction ? '新增附件' : '附件'}
            placeholder="選擇圖片或 PDF（最多 5 個）"
            multiple
            clearable
            leftSection={<IconPaperclip size={16} />}
            accept="image/jpeg,image/png,image/webp,image/gif,application/pdf"
            value={attachments}
            onChange={setAttachments}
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
            <Button type="submit" loading={isSubmitting}>
              儲存
            </Button>
          </Group>
        </Stack>
      </form>

      <CurrencyCalculatorModal
        opened={calcTarget !== null}
        onClose={() => setCalcTarget(null)}
        initialFromCurrency={currency}
        initialToCurrency={calcToCurrency}
        initialAmount={numericAmount > 0 ? numericAmount : undefined}
        onApply={(converted) => {
          if (calcTarget === 'to') {
            setToAccountAmountMajor(converted)
          } else {
            setAccountAmountMajor(converted)
          }
        }}
      />
    </>
  )
}

export function TransactionModal({
  opened,
  onClose,
  initialMode = 'expense',
  initialTemplate = null,
  initialCategory = null,
  editingTransaction = null,
  reimbursementFor = null,
}: TransactionModalProps) {
  const { data: accounts = [] } = useAccounts()
  const { data: categories = [] } = useCategories()
  const { data: tags = [] } = useTags()
  const { data: payees = [] } = usePayees()
  const { data: userSettings } = useUserSettings()

  const enabledAccounts = useMemo(
    () => accounts.filter((a) => a.enabled),
    [accounts],
  )
  const enabledCategories = useMemo(
    () => categories.filter((c) => c.enabled),
    [categories],
  )
  const enabledTags = useMemo(() => tags.filter((t) => t.enabled), [tags])
  const enabledPayees = useMemo(
    () => payees.filter((p) => p.enabled),
    [payees],
  )
  const favCurrencies = useMemo(
    () => userSettings?.favCurrencies ?? [],
    [userSettings?.favCurrencies],
  )

  const modalTitle = editingTransaction
    ? '編輯交易'
    : reimbursementFor
      ? '關聯還款'
      : initialTemplate
        ? `記帳：${initialTemplate.name}`
        : '新增記帳'

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={modalTitle}
      size="md"
      centered
    >
      {opened && (
        <TransactionForm
          key={`${initialMode}-${initialTemplate?.id ?? ''}-${initialCategory?.id ?? ''}-${editingTransaction?.id ?? ''}-${reimbursementFor?.id ?? ''}`}
          onClose={onClose}
          initialMode={initialMode}
          initialTemplate={initialTemplate}
          initialCategory={initialCategory}
          editingTransaction={editingTransaction}
          reimbursementFor={reimbursementFor}
          enabledAccounts={enabledAccounts}
          enabledCategories={enabledCategories}
          enabledTags={enabledTags}
          enabledPayees={enabledPayees}
          allAccounts={accounts}
          favCurrencies={favCurrencies}
        />
      )}
    </Modal>
  )
}
