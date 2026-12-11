import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { pb, type Category } from '../pocketbase'
import { getCurrentUserId, queryKeys } from './keys'

export function useCategories() {
  return useQuery({
    queryKey: queryKeys.categories,
    queryFn: () =>
      pb.collection('categories').getFullList<Category>({
        sort: '+weight,+name',
      }),
  })
}

export type CategoryInput = Omit<
  Category,
  'id' | 'created' | 'updated' | 'userId'
>

export function useCreateCategory() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (input: CategoryInput) => {
      const userId = getCurrentUserId()
      return pb.collection('categories').create<Category>({
        ...input,
        userId,
      })
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.categories })
    },
  })
}

export function useUpdateCategory() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (vars: {
      id: string
      input: Partial<CategoryInput>
    }) => pb.collection('categories').update<Category>(vars.id, vars.input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.categories })
      void queryClient.invalidateQueries({ queryKey: queryKeys.analytics })
    },
  })
}

export function useDeleteCategory() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (id: string) => {
      await pb.collection('categories').delete(id)
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.categories })
      void queryClient.invalidateQueries({ queryKey: queryKeys.analytics })
    },
  })
}
