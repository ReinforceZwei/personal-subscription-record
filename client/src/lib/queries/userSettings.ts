import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { pb, type ColorMode, type UserSettings } from '../pocketbase'
import { getCurrentUserId, queryKeys } from './keys'

export function useUserSettings() {
  return useQuery({
    queryKey: queryKeys.userSettings,
    queryFn: async () => {
      const list = await pb
        .collection('userSettings')
        .getList<UserSettings>(1, 1)
      return list.items[0] ?? null
    },
  })
}

export function useUpdateUserSettings() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (vars: {
      id?: string
      colorMode?: ColorMode
      favCurrencies?: string[]
    }) => {
      const userId = getCurrentUserId()
      if (vars.id) {
        const payload: Partial<
          Pick<UserSettings, 'colorMode' | 'favCurrencies'>
        > = {}
        if (vars.colorMode !== undefined) payload.colorMode = vars.colorMode
        if (vars.favCurrencies !== undefined)
          payload.favCurrencies = vars.favCurrencies
        return pb
          .collection('userSettings')
          .update<UserSettings>(vars.id, payload)
      }

      const existing = await pb
        .collection('userSettings')
        .getList<UserSettings>(1, 1)
      if (existing.items[0]) {
        const payload: Partial<
          Pick<UserSettings, 'colorMode' | 'favCurrencies'>
        > = {}
        if (vars.colorMode !== undefined) payload.colorMode = vars.colorMode
        if (vars.favCurrencies !== undefined)
          payload.favCurrencies = vars.favCurrencies
        return pb
          .collection('userSettings')
          .update<UserSettings>(existing.items[0].id, payload)
      }

      return pb.collection('userSettings').create<UserSettings>({
        userId,
        colorMode: vars.colorMode ?? 'system',
        favCurrencies: vars.favCurrencies ?? ['HKD', 'USD', 'JPY'],
      })
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.userSettings })
    },
  })
}
