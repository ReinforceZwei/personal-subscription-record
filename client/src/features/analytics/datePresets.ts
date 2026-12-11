import dayjs from 'dayjs'

export type DatePreset =
  | 'thisMonth'
  | 'lastMonth'
  | 'last3Months'
  | 'thisYear'
  | 'all'
  | 'custom'

export function getPresetRange(preset: Exclude<DatePreset, 'custom'>): {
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

export function toDateStr(val: Date | string | null): string {
  if (!val) return ''
  return dayjs(val).format('YYYY-MM-DD')
}
