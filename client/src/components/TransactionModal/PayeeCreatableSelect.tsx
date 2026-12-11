import { useState } from 'react'
import {
  ActionIcon,
  Anchor,
  Box,
  Combobox,
  Group,
  InputBase,
  Text,
  useCombobox,
} from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { IconPlus } from '@tabler/icons-react'
import type { Payee } from '@/lib/pocketbase'
import { usePayeeSuggestions } from '@/lib/queries'

export interface PayeeCreatableSelectProps {
  payees: Payee[]
  categoryId?: string
  value: string
  onChange: (payeeId: string) => void
  onCreate: (name: string) => Promise<Payee>
  creating: boolean
}

/**
 * Searchable payee combobox with category-based usage suggestions and inline creation.
 */
export function PayeeCreatableSelect({
  payees,
  categoryId,
  value,
  onChange,
  onCreate,
  creating,
}: PayeeCreatableSelectProps) {
  const combobox = useCombobox({
    onDropdownClose: () => combobox.resetSelectedOption(),
  })

  const [showAll, setShowAll] = useState(false)
  const [prevCategoryId, setPrevCategoryId] = useState(categoryId)
  if (categoryId !== prevCategoryId) {
    setPrevCategoryId(categoryId)
    setShowAll(false)
  }

  const effectiveCategoryId = showAll ? undefined : categoryId
  const { data: suggestionsData } = usePayeeSuggestions(effectiveCategoryId)

  const selectedPayee = payees.find((p) => p.id === value)
  const [search, setSearch] = useState('')
  const [isEditing, setIsEditing] = useState(false)

  const displayValue = isEditing ? search : (selectedPayee?.name ?? '')
  const trimmedSearch = search.trim()
  const exactMatch = payees.some(
    (p) => p.name.toLowerCase() === trimmedSearch.toLowerCase(),
  )

  const sourceList: Array<{ id: string; name: string; count?: number }> =
    suggestionsData?.items ?? payees

  const filtered = sourceList.filter((p) =>
    p.name.toLowerCase().includes(trimmedSearch.toLowerCase()),
  )

  return (
    <Combobox
      store={combobox}
      withinPortal
      zIndex={400}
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
              <Group justify="space-between" gap="xs" wrap="nowrap">
                <Text size="sm" truncate>
                  {item.name}
                </Text>
                {item.count !== undefined && item.count > 0 && (
                  <Text size="xs" c="dimmed" style={{ flexShrink: 0 }}>
                    {item.count} 次
                  </Text>
                )}
              </Group>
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
            <Combobox.Empty>
              {categoryId && !showAll ? '此分類尚無常用交易對象' : '無交易對象'}
            </Combobox.Empty>
          )}
        </Combobox.Options>
        {categoryId && (
          <Box
            px="xs"
            py={6}
            style={{
              borderTop: '1px solid var(--mantine-color-default-border)',
            }}
          >
            <Anchor
              component="button"
              type="button"
              size="xs"
              onMouseDown={(e) => {
                e.preventDefault()
                setShowAll((v) => !v)
              }}
            >
              {showAll ? '僅顯示此分類常用對象' : '顯示全部交易對象'}
            </Anchor>
          </Box>
        )}
      </Combobox.Dropdown>
    </Combobox>
  )
}
