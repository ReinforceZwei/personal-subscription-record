import { useMemo, useState } from 'react'
import {
  ActionIcon,
  Button,
  Combobox,
  FileInput,
  Group,
  InputBase,
  Modal,
  MultiSelect,
  NumberInput,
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
  IconCalculator,
  IconPaperclip,
  IconPlus,
} from '@tabler/icons-react'
import { getCurrencyInfo, orderCurrencies } from '@/lib/currencies'
import {
  getCurrencyExponent,
  type Account,
  type Category,
  type Payee,
  type Tag,
  type Template,
} from '@/lib/pocketbase'
import {
  useAccounts,
  useCategories,
  useCreatePayee,
  useCreateTransaction,
  usePayees,
  useTags,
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
  enabledAccounts: Account[]
  enabledCategories: Category[]
  enabledTags: Tag[]
  enabledPayees: Payee[]
  favCurrencies: string[]
}

function TransactionForm({
  onClose,
  initialMode,
  initialTemplate,
  initialCategory,
  enabledAccounts,
  enabledCategories,
  enabledTags,
  enabledPayees,
  favCurrencies,
}: TransactionFormProps) {
  const createTransaction = useCreateTransaction()
  const createPayee = useCreatePayee()

  const defaultAccount = enabledAccounts[0]
  const defaultCurrency =
    favCurrencies[0] || defaultAccount?.currency || 'HKD'

  const defaults = useMemo(
    () =>
      toTransactionFormDefaults({
        mode: initialMode,
        template: initialTemplate,
        category: initialCategory,
        defaultCurrency,
        defaultAccountId: defaultAccount?.id ?? '',
      }),
    [
      initialMode,
      initialTemplate,
      initialCategory,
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
  const [date, setDate] = useState<Date | string | null>(() => new Date())
  const [name, setName] = useState(defaults.name)
  const [description, setDescription] = useState(defaults.description)
  const [attachments, setAttachments] = useState<File[]>([])
  const [calcTarget, setCalcTarget] = useState<CalcTarget>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const selectedAccount = useMemo(
    () => enabledAccounts.find((a) => a.id === accountId),
    [enabledAccounts, accountId],
  )
  const selectedToAccount = useMemo(
    () => enabledAccounts.find((a) => a.id === toAccountId),
    [enabledAccounts, toAccountId],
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
      enabledAccounts.map((a) => ({
        value: a.id,
        label: `${a.name} (${a.currency})`,
      })),
    [enabledAccounts],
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
    if (attachments.length > 5) {
      setErrorMsg('最多只能上傳 5 個附件')
      return
    }

    const isoDate =
      date instanceof Date
        ? date.toISOString()
        : date
          ? new Date(date).toISOString()
          : new Date().toISOString()

    try {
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

  return (
    <>
      <form onSubmit={handleSubmit}>
        <Stack gap="sm">
          <SegmentedControl
            fullWidth
            value={mode}
            onChange={(val) => setMode(val as TransactionMode)}
            data={[
              { label: '支出', value: 'expense' },
              { label: '收入', value: 'income' },
              { label: '轉帳', value: 'transfer' },
            ]}
          />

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

          <FileInput
            label="附件"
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
            <Button type="submit" loading={createTransaction.isPending}>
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

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={initialTemplate ? `記帳：${initialTemplate.name}` : '新增記帳'}
      size="md"
      centered
    >
      {opened && (
        <TransactionForm
          key={`${initialMode}-${initialTemplate?.id ?? ''}-${initialCategory?.id ?? ''}`}
          onClose={onClose}
          initialMode={initialMode}
          initialTemplate={initialTemplate}
          initialCategory={initialCategory}
          enabledAccounts={enabledAccounts}
          enabledCategories={enabledCategories}
          enabledTags={enabledTags}
          enabledPayees={enabledPayees}
          favCurrencies={favCurrencies}
        />
      )}
    </Modal>
  )
}
