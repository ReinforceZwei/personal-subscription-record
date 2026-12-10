import { describe, expect, it } from 'vitest'
import {
  formatRRuleLabel,
  parseRRuleToPreset,
  presetToRRule,
  validateRRule,
} from './rrule'

describe('rrule helpers', () => {
  it('converts presets to RFC 5545 RRULE strings', () => {
    expect(presetToRRule('monthly')).toBe('FREQ=MONTHLY;INTERVAL=1')
    expect(presetToRRule('weekly')).toBe('FREQ=WEEKLY;INTERVAL=1')
    expect(presetToRRule('yearly')).toBe('FREQ=YEARLY;INTERVAL=1')
    expect(presetToRRule('every_n_months', 3)).toBe('FREQ=MONTHLY;INTERVAL=3')
    expect(presetToRRule('custom', 2, ' FREQ=MONTHLY;BYMONTHDAY=15 ')).toBe(
      'FREQ=MONTHLY;BYMONTHDAY=15',
    )
  })

  it('parses RRULE strings back into presets', () => {
    expect(parseRRuleToPreset('FREQ=MONTHLY')).toMatchObject({
      preset: 'monthly',
    })
    expect(parseRRuleToPreset('FREQ=MONTHLY;INTERVAL=1')).toMatchObject({
      preset: 'monthly',
    })
    expect(parseRRuleToPreset('FREQ=WEEKLY;INTERVAL=1')).toMatchObject({
      preset: 'weekly',
    })
    expect(parseRRuleToPreset('FREQ=YEARLY')).toMatchObject({
      preset: 'yearly',
    })
    expect(parseRRuleToPreset('FREQ=MONTHLY;INTERVAL=6')).toMatchObject({
      preset: 'every_n_months',
      intervalMonths: 6,
    })
    expect(
      parseRRuleToPreset('FREQ=MONTHLY;BYMONTHDAY=1,15'),
    ).toMatchObject({
      preset: 'custom',
      customRRule: 'FREQ=MONTHLY;BYMONTHDAY=1,15',
    })
  })

  it('formats human-readable Traditional Chinese labels', () => {
    expect(formatRRuleLabel('FREQ=MONTHLY;INTERVAL=1')).toBe('每月')
    expect(formatRRuleLabel('FREQ=WEEKLY')).toBe('每週')
    expect(formatRRuleLabel('FREQ=YEARLY;INTERVAL=1')).toBe('每年')
    expect(formatRRuleLabel('FREQ=DAILY;INTERVAL=1')).toBe('每天')
    expect(formatRRuleLabel('FREQ=MONTHLY;INTERVAL=3')).toBe('每 3 個月')
    expect(formatRRuleLabel('FREQ=WEEKLY;INTERVAL=2')).toBe('每 2 週')
    expect(formatRRuleLabel('FREQ=MONTHLY;BYMONTHDAY=15')).toBe(
      '自訂 (FREQ=MONTHLY;BYMONTHDAY=15)',
    )
    expect(formatRRuleLabel('')).toBe('未設定')
  })

  it('validates RRULE strings', () => {
    expect(validateRRule('FREQ=MONTHLY;INTERVAL=1')).toBeNull()
    expect(validateRRule('FREQ=MONTHLY;BYMONTHDAY=15')).toBeNull()
    expect(validateRRule('')).not.toBeNull()
    expect(validateRRule('INVALID')).not.toBeNull()
    expect(validateRRule('FREQ=HOURLY')).not.toBeNull()
    expect(validateRRule('FREQ=MONTHLY;INTERVAL=0')).not.toBeNull()
  })
})
