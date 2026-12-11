import { useState } from 'react'
import {
  ActionIcon,
  Button,
  Group,
  Modal,
  NumberInput,
  Stack,
  Text,
  Tooltip,
} from '@mantine/core'
import { DateTimePicker } from '@mantine/dates'
import { useForm } from '@mantine/form'
import { notifications } from '@mantine/notifications'
import { IconCalculator, IconCheck } from '@tabler/icons-react'
import { CurrencyCalculatorModal } from '@/components/CurrencyCalculatorModal'
import { getCurrencyInfo } from '@/lib/currencies'
import {
  getCurrencyExponent,
  toMinorUnits,
  fromMinorUnits,
  type Account,
  type RecurringPlan,
} from '@/lib/pocketbase'
import { useConfirmRecurringPlan } from '@/lib/queries'
import { needsAccountAmount } from '@/lib/transaction'

interface ConfirmReminderFormProps {
  plan: RecurringPlan
  account?: Account
  onClose: () => void
}

function ConfirmReminderForm({
  plan,
  account,
  onClose,
}: ConfirmReminderFormProps) {
  const confirmPlan = useConfirmRecurringPlan()
  const crossCurrency = needsAccountAmount(plan.currency, account?.currency)

  const form = useForm<{
    amountMajor: number | string
    date: Date | string | null
    accountAmountMajor: number | string
  }>({
    initialValues: {
      amountMajor: fromMinorUnits(plan.amount, plan.currency),
      date: plan.nextDueDate ? new Date(plan.nextDueDate) : new Date(),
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

export interface ConfirmReminderModalProps {
  plan: RecurringPlan | null
  account?: Account
  onClose: () => void
}

/**
 * Modal for confirming a due recurring plan reminder and recording the transaction.
 */
export function ConfirmReminderModal({
  plan,
  account,
  onClose,
}: ConfirmReminderModalProps) {
  return (
    <Modal
      opened={plan !== null}
      onClose={onClose}
      title="確認定期交易入帳"
      size="sm"
      centered
    >
      {plan && (
        <ConfirmReminderForm
          key={plan.id}
          plan={plan}
          account={account}
          onClose={onClose}
        />
      )}
    </Modal>
  )
}
