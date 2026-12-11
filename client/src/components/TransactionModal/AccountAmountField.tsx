import {
  ActionIcon,
  Group,
  NumberInput,
  Text,
  Tooltip,
  type NumberInputProps,
} from '@mantine/core'
import { IconCalculator } from '@tabler/icons-react'
import { getCurrencyInfo } from '@/lib/currencies'
import { getCurrencyExponent } from '@/lib/pocketbase'

export interface AccountAmountFieldProps
  extends Omit<NumberInputProps, 'label' | 'currency'> {
  label: string
  currency: string
  onOpenCalculator: () => void
}

/**
 * Cross-currency account amount input paired with a currency calculator trigger.
 */
export function AccountAmountField({
  label,
  currency,
  onOpenCalculator,
  ...numberInputProps
}: AccountAmountFieldProps) {
  return (
    <Group align="flex-end" gap="xs" wrap="nowrap">
      <NumberInput
        label={label}
        placeholder="0.00"
        required
        min={0}
        decimalScale={getCurrencyExponent(currency)}
        leftSection={
          <Text size="xs" c="dimmed">
            {getCurrencyInfo(currency).symbol}
          </Text>
        }
        hideControls
        style={{ flex: 1 }}
        {...numberInputProps}
      />
      <Tooltip label="開啟匯率計算機">
        <ActionIcon
          variant="light"
          size={36}
          onClick={onOpenCalculator}
          aria-label="開啟匯率計算機"
        >
          <IconCalculator size={18} />
        </ActionIcon>
      </Tooltip>
    </Group>
  )
}
