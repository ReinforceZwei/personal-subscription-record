import { useMemo, useState } from 'react'
import {
  ActionIcon,
  Alert,
  Button,
  CopyButton,
  Group,
  Modal,
  NumberInput,
  Paper,
  Select,
  Stack,
  Text,
  Tooltip,
} from '@mantine/core'
import {
  IconAlertCircle,
  IconArrowsUpDown,
  IconCheck,
  IconCopy,
} from '@tabler/icons-react'
import {
  CALC_DEST_CURRENCY_KEY,
  CALC_SOURCE_CURRENCY_KEY,
  convertCurrency,
  getCurrencyInfo,
  orderCurrencies,
  resolveCalculatorCurrencies,
  saveCalculatorCurrency,
} from '@/lib/currencies'
import { getCurrencyExponent } from '@/lib/pocketbase'
import { useCurrencyRates, useUserSettings } from '@/lib/queries'

export interface CurrencyCalculatorModalProps {
  opened: boolean
  onClose: () => void
  onApply?: (amount: number) => void
  initialFromCurrency?: string
  initialToCurrency?: string
  initialAmount?: number
}

function CurrencyCalculatorForm({
  onClose,
  onApply,
  initialFromCurrency,
  initialToCurrency,
  initialAmount,
}: Omit<CurrencyCalculatorModalProps, 'opened'>) {
  const { data: userSettings } = useUserSettings()
  const { data: rateData, isLoading, isError } = useCurrencyRates()

  const favCurrencies = useMemo(
    () => userSettings?.favCurrencies ?? [],
    [userSettings?.favCurrencies],
  )

  const [source, setSource] = useState(
    () =>
      resolveCalculatorCurrencies({
        initialFromCurrency,
        initialToCurrency,
        favCurrencies,
      }).source,
  )
  const [dest, setDest] = useState(
    () =>
      resolveCalculatorCurrencies({
        initialFromCurrency,
        initialToCurrency,
        favCurrencies,
      }).dest,
  )
  const [amount, setAmount] = useState<number | string>(() =>
    initialAmount !== undefined && initialAmount > 0 ? initialAmount : '',
  )

  const currencyOptions = useMemo(() => {
    const ordered = orderCurrencies(favCurrencies, [source, dest])
    return ordered.map((c) => ({
      value: c.code,
      label: c.name,
    }))
  }, [favCurrencies, source, dest])

  const numericAmount = typeof amount === 'number' ? amount : Number(amount) || 0

  const convertedAmount = useMemo(() => {
    if (!rateData?.rates || !source || !dest || numericAmount <= 0) return 0
    const raw = convertCurrency(numericAmount, source, dest, rateData.rates)
    const exp = getCurrencyExponent(dest)
    const factor = 10 ** exp
    return Math.round((raw + Number.EPSILON) * factor) / factor
  }, [rateData, source, dest, numericAmount])

  const sourceInfo = getCurrencyInfo(source)
  const destInfo = getCurrencyInfo(dest)
  const destExp = getCurrencyExponent(dest)

  const handleSourceChange = (val: string | null) => {
    if (!val) return
    setSource(val)
    if (!initialFromCurrency) {
      saveCalculatorCurrency(CALC_SOURCE_CURRENCY_KEY, val)
    }
  }

  const handleDestChange = (val: string | null) => {
    if (!val) return
    setDest(val)
    if (!initialToCurrency) {
      saveCalculatorCurrency(CALC_DEST_CURRENCY_KEY, val)
    }
  }

  const handleSwap = () => {
    setSource(dest)
    setDest(source)
    if (!initialFromCurrency && !initialToCurrency) {
      saveCalculatorCurrency(CALC_SOURCE_CURRENCY_KEY, dest)
      saveCalculatorCurrency(CALC_DEST_CURRENCY_KEY, source)
    }
  }

  return (
    <Stack gap="md">
      {isError && (
        <Alert
          color="red"
          icon={<IconAlertCircle size={16} />}
          variant="light"
        >
          無法載入最新匯率，請檢查網路連線。
        </Alert>
      )}

      <Group align="flex-end" gap="xs" wrap="nowrap">
        <Select
          label="由貨幣"
          data={currencyOptions}
          value={source}
          onChange={handleSourceChange}
          searchable
          style={{ flex: 1 }}
        />
        <NumberInput
          label="金額"
          placeholder="0"
          value={amount}
          onChange={setAmount}
          min={0}
          decimalScale={getCurrencyExponent(source)}
          leftSection={
            <Text size="xs" c="dimmed">
              {sourceInfo.symbol}
            </Text>
          }
          hideControls
          style={{ flex: 1 }}
        />
      </Group>

      <Group justify="center">
        <Tooltip label="對調貨幣">
          <ActionIcon
            variant="light"
            size="lg"
            radius="xl"
            onClick={handleSwap}
            aria-label="對調貨幣"
          >
            <IconArrowsUpDown size={18} />
          </ActionIcon>
        </Tooltip>
      </Group>

      <Select
        label="轉換到"
        data={currencyOptions}
        value={dest}
        onChange={handleDestChange}
        searchable
      />

      <Paper withBorder p="md" radius="md">
        <Group justify="space-between" align="center">
          <div>
            <Text size="xs" c="dimmed">
              換算結果
            </Text>
            <Text size="xl" fw={700}>
              {destInfo.symbol}{' '}
              {convertedAmount.toLocaleString('zh-TW', {
                minimumFractionDigits: destExp,
                maximumFractionDigits: destExp,
              })}
            </Text>
            {isLoading && (
              <Text size="xs" c="dimmed">
                載入匯率中…
              </Text>
            )}
          </div>

          <CopyButton value={String(convertedAmount)}>
            {({ copied, copy }) => (
              <Tooltip label={copied ? '已複製' : '複製金額'}>
                <ActionIcon
                  variant="subtle"
                  color={copied ? 'teal' : 'gray'}
                  onClick={copy}
                  aria-label="複製金額"
                >
                  {copied ? <IconCheck size={18} /> : <IconCopy size={18} />}
                </ActionIcon>
              </Tooltip>
            )}
          </CopyButton>
        </Group>
      </Paper>

      {onApply && (
        <Group justify="flex-end" mt="xs">
          <Button variant="default" onClick={onClose}>
            取消
          </Button>
          <Button
            disabled={convertedAmount <= 0}
            onClick={() => {
              onApply(convertedAmount)
              onClose()
            }}
          >
            套用金額
          </Button>
        </Group>
      )}
    </Stack>
  )
}

export function CurrencyCalculatorModal({
  opened,
  onClose,
  onApply,
  initialFromCurrency,
  initialToCurrency,
  initialAmount,
}: CurrencyCalculatorModalProps) {
  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title="匯率計算機"
      centered
      size="sm"
    >
      {opened && (
        <CurrencyCalculatorForm
          key={`${initialFromCurrency ?? ''}-${initialToCurrency ?? ''}-${initialAmount ?? ''}`}
          onClose={onClose}
          onApply={onApply}
          initialFromCurrency={initialFromCurrency}
          initialToCurrency={initialToCurrency}
          initialAmount={initialAmount}
        />
      )}
    </Modal>
  )
}
