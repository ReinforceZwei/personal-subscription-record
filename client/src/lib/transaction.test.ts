import { describe, expect, it } from 'vitest'
import type { Category, Template } from './pocketbase'
import {
  buildSingleTransactionPayload,
  buildTransferPayloads,
  needsAccountAmount,
  toTransactionFormDefaults,
} from './transaction'

describe('transaction helpers', () => {
  it('detects when accountAmount is required', () => {
    expect(needsAccountAmount('HKD', 'HKD')).toBe(false)
    expect(needsAccountAmount('hkd', 'HKD')).toBe(false)
    expect(needsAccountAmount('JPY', 'HKD')).toBe(true)
    expect(needsAccountAmount('JPY', undefined)).toBe(false)
  })

  it('builds single transaction payload with minor units and cross-currency accountAmount', () => {
    const sameCurrency = buildSingleTransactionPayload({
      userId: 'u1',
      type: 'expense',
      amountMajor: 45.5,
      currency: 'hkd',
      accountId: 'acc1',
      accountCurrency: 'HKD',
      accountAmountMajor: 999,
      date: '2026-04-10T12:00:00.000Z',
      categoryId: 'cat1',
      name: '午餐',
    })
    expect(sameCurrency.currency).toBe('HKD')
    expect(sameCurrency.amount).toBe(4550)
    expect(sameCurrency.accountAmount).toBe(0)
    expect(sameCurrency.transferGroupId).toBe('')
    expect(sameCurrency.transactionGroupId).toBe('')

    const crossCurrency = buildSingleTransactionPayload({
      userId: 'u1',
      type: 'expense',
      amountMajor: 1500,
      currency: 'JPY',
      accountId: 'acc1',
      accountCurrency: 'HKD',
      accountAmountMajor: 78.25,
      date: '2026-04-10T12:00:00.000Z',
    })
    expect(crossCurrency.amount).toBe(1500)
    expect(crossCurrency.accountAmount).toBe(7825)
  })

  it('builds two linked transfer payloads with shared transferGroupId and empty transactionGroupId', () => {
    const [expenseLeg, incomeLeg] = buildTransferPayloads({
      userId: 'u1',
      fromAccountId: 'acc_hkd',
      fromAccountCurrency: 'HKD',
      toAccountId: 'acc_jpy',
      toAccountCurrency: 'JPY',
      amountMajor: 500,
      currency: 'HKD',
      toAccountAmountMajor: 9500,
      date: '2026-04-10T12:00:00.000Z',
      name: '換匯',
      transferGroupId: 'fixed-uuid-1234',
    })

    expect(expenseLeg.type).toBe('expense')
    expect(expenseLeg.accountId).toBe('acc_hkd')
    expect(expenseLeg.amount).toBe(50000)
    expect(expenseLeg.accountAmount).toBe(0)
    expect(expenseLeg.transferGroupId).toBe('fixed-uuid-1234')
    expect(expenseLeg.transactionGroupId).toBe('')

    expect(incomeLeg.type).toBe('income')
    expect(incomeLeg.accountId).toBe('acc_jpy')
    expect(incomeLeg.amount).toBe(50000)
    expect(incomeLeg.accountAmount).toBe(9500)
    expect(incomeLeg.transferGroupId).toBe('fixed-uuid-1234')
    expect(incomeLeg.transactionGroupId).toBe('')
  })

  it('prefills form defaults from template or category', () => {
    const template: Template = {
      id: 'tpl1',
      created: '',
      updated: '',
      userId: 'u1',
      name: '早餐',
      transactionName: '港式早餐',
      transactionDescription: '奶茶+多士',
      type: 'expense',
      amount: 3800,
      currency: 'HKD',
      accountId: 'acc1',
      categoryId: 'cat_food',
      payeeId: 'payee1',
      tagIds: ['tag1'],
      weight: 10,
      enabled: true,
    }

    const fromTpl = toTransactionFormDefaults({ template })
    expect(fromTpl.mode).toBe('expense')
    expect(fromTpl.amountMajor).toBe(38)
    expect(fromTpl.currency).toBe('HKD')
    expect(fromTpl.accountId).toBe('acc1')
    expect(fromTpl.categoryId).toBe('cat_food')
    expect(fromTpl.payeeId).toBe('payee1')
    expect(fromTpl.tagIds).toEqual(['tag1'])
    expect(fromTpl.name).toBe('港式早餐')
    expect(fromTpl.description).toBe('奶茶+多士')

    const category: Category = {
      id: 'cat_transport',
      created: '',
      updated: '',
      userId: 'u1',
      name: '交通',
      description: '',
      color: '#1c7ed6',
      icon: '',
      weight: 20,
      enabled: true,
    }
    const fromCat = toTransactionFormDefaults({
      category,
      defaultCurrency: 'TWD',
      defaultAccountId: 'acc_twd',
    })
    expect(fromCat.categoryId).toBe('cat_transport')
    expect(fromCat.currency).toBe('TWD')
    expect(fromCat.accountId).toBe('acc_twd')
    expect(fromCat.amountMajor).toBe('')
  })
})
