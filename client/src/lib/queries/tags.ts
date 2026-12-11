import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { pb, type Tag } from '../pocketbase'
import { getCurrentUserId, queryKeys } from './keys'

export function useTags() {
  return useQuery({
    queryKey: queryKeys.tags,
    queryFn: () =>
      pb.collection('tags').getFullList<Tag>({
        sort: '+name',
      }),
  })
}

export type TagInput = Omit<Tag, 'id' | 'created' | 'updated' | 'userId'>

export function useCreateTag() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (input: TagInput) => {
      const userId = getCurrentUserId()
      return pb.collection('tags').create<Tag>({
        ...input,
        name: input.name.trim(),
        userId,
      })
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.tags })
    },
  })
}

export function useUpdateTag() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (vars: { id: string; input: Partial<TagInput> }) =>
      pb.collection('tags').update<Tag>(vars.id, {
        ...vars.input,
        ...(vars.input.name !== undefined
          ? { name: vars.input.name.trim() }
          : {}),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.tags })
    },
  })
}

export function useDeleteTag() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (id: string) => {
      await pb.collection('tags').delete(id)
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.tags })
    },
  })
}
