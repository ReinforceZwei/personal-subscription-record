export type RRulePreset =
  | 'monthly'
  | 'weekly'
  | 'yearly'
  | 'every_n_months'
  | 'custom'

export interface ParsedRRulePreset {
  preset: RRulePreset
  intervalMonths: number
  customRRule: string
}

const VALID_FREQS = new Set(['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'])

export function presetToRRule(
  preset: RRulePreset,
  intervalMonths = 2,
  customRRule = '',
): string {
  switch (preset) {
    case 'monthly':
      return 'FREQ=MONTHLY;INTERVAL=1'
    case 'weekly':
      return 'FREQ=WEEKLY;INTERVAL=1'
    case 'yearly':
      return 'FREQ=YEARLY;INTERVAL=1'
    case 'every_n_months': {
      const n = Math.max(1, Math.floor(intervalMonths || 2))
      return `FREQ=MONTHLY;INTERVAL=${n}`
    }
    case 'custom':
      return customRRule.trim()
  }
}

export function parseRRuleParts(
  rruleStr: string,
): Record<string, string> | null {
  const cleaned = rruleStr.trim().replace(/^RRULE:/i, '')
  if (!cleaned) return null
  const parts: Record<string, string> = {}
  for (const segment of cleaned.split(';')) {
    const trimmed = segment.trim()
    if (!trimmed) continue
    const eqIdx = trimmed.indexOf('=')
    if (eqIdx <= 0 || eqIdx === trimmed.length - 1) return null
    const key = trimmed.slice(0, eqIdx).trim().toUpperCase()
    const val = trimmed.slice(eqIdx + 1).trim().toUpperCase()
    parts[key] = val
  }
  return Object.keys(parts).length > 0 ? parts : null
}

export function parseRRuleToPreset(rruleStr: string): ParsedRRulePreset {
  const trimmed = rruleStr.trim()
  const parts = parseRRuleParts(trimmed)
  if (!parts || !parts.FREQ) {
    return {
      preset: 'custom',
      intervalMonths: 2,
      customRRule: trimmed,
    }
  }

  const keys = Object.keys(parts)
  const hasOnlyFreqAndInterval = keys.every(
    (k) => k === 'FREQ' || k === 'INTERVAL',
  )
  if (!hasOnlyFreqAndInterval) {
    return {
      preset: 'custom',
      intervalMonths: 2,
      customRRule: trimmed,
    }
  }

  const interval = parts.INTERVAL ? Number(parts.INTERVAL) : 1
  if (!Number.isInteger(interval) || interval < 1) {
    return {
      preset: 'custom',
      intervalMonths: 2,
      customRRule: trimmed,
    }
  }

  if (parts.FREQ === 'WEEKLY' && interval === 1) {
    return { preset: 'weekly', intervalMonths: 2, customRRule: trimmed }
  }
  if (parts.FREQ === 'YEARLY' && interval === 1) {
    return { preset: 'yearly', intervalMonths: 2, customRRule: trimmed }
  }
  if (parts.FREQ === 'MONTHLY') {
    if (interval === 1) {
      return { preset: 'monthly', intervalMonths: 2, customRRule: trimmed }
    }
    return {
      preset: 'every_n_months',
      intervalMonths: interval,
      customRRule: trimmed,
    }
  }

  return {
    preset: 'custom',
    intervalMonths: 2,
    customRRule: trimmed,
  }
}

export function formatRRuleLabel(rruleStr: string): string {
  const trimmed = rruleStr.trim()
  if (!trimmed) return '未設定'

  const parts = parseRRuleParts(trimmed)
  if (!parts || !parts.FREQ || !VALID_FREQS.has(parts.FREQ)) {
    return `自訂 (${trimmed})`
  }

  const keys = Object.keys(parts)
  const hasExtra = keys.some((k) => k !== 'FREQ' && k !== 'INTERVAL')
  const interval = parts.INTERVAL ? Number(parts.INTERVAL) : 1

  if (hasExtra || !Number.isInteger(interval) || interval < 1) {
    return `自訂 (${trimmed})`
  }

  const unitMap: Record<string, string> = {
    DAILY: '天',
    WEEKLY: '週',
    MONTHLY: '個月',
    YEARLY: '年',
  }

  if (interval === 1) {
    switch (parts.FREQ) {
      case 'DAILY':
        return '每天'
      case 'WEEKLY':
        return '每週'
      case 'MONTHLY':
        return '每月'
      case 'YEARLY':
        return '每年'
    }
  }

  return `每 ${interval} ${unitMap[parts.FREQ]}`
}

export function validateRRule(rruleStr: string): string | null {
  const trimmed = rruleStr.trim()
  if (!trimmed) {
    return '請輸入重複週期規則 (RRULE)'
  }
  const parts = parseRRuleParts(trimmed)
  if (!parts) {
    return 'RRULE 格式不正確，應為 KEY=VALUE;... 形式'
  }
  if (!parts.FREQ || !VALID_FREQS.has(parts.FREQ)) {
    return 'RRULE 必須包含有效的 FREQ（DAILY、WEEKLY、MONTHLY 或 YEARLY）'
  }
  if (parts.INTERVAL !== undefined) {
    const interval = Number(parts.INTERVAL)
    if (!Number.isInteger(interval) || interval < 1) {
      return 'INTERVAL 必須為大於 0 的整數'
    }
  }
  return null
}
