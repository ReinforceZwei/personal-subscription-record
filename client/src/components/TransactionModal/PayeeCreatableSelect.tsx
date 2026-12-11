import { useState } from 'react'
import {
  ActionIcon,
  Combobox,
  Group,
  InputBase,
  Text,
  useCombobox,
} from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { IconPlus } from '@tabler/icons-react'
import type { Payee } from '@/lib/pocketbase'

export interface PayeeCreatableSelectProps {
  payees: Payee[]
  value: string
  onChange: (payeeId: string) => void
  onCreate: (name: string) => Promise<Payee>
  creating: boolean
}

/**
 * Searchable payee combobox with inline creation of new payees.
 */
export function PayeeCreatableSelect({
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
