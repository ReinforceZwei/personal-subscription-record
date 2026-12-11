export { BUDGET_PERIOD_LABELS as PERIOD_LABELS } from '@/lib/constants'

export const COLOR_SWATCHES = [
  '#228be6',
  '#12b886',
  '#40c057',
  '#fab005',
  '#fd7e14',
  '#fa5252',
  '#e64980',
  '#be4bdb',
  '#7950f2',
  '#4c6ef5',
  '#15aabf',
  '#868e96',
]

export function getErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message
  return '操作失敗，請稍後再試'
}
