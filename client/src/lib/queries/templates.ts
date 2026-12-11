import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { pb, type Template } from '../pocketbase'
import { getCurrentUserId, queryKeys } from './keys'

export function useTemplates() {
  return useQuery({
    queryKey: queryKeys.templates,
    queryFn: () =>
      pb.collection('templates').getFullList<Template>({
        sort: '+weight,+name',
      }),
  })
}

export type TemplateInput = Omit<
  Template,
  'id' | 'created' | 'updated' | 'userId'
>

export function useCreateTemplate() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (input: TemplateInput) => {
      const userId = getCurrentUserId()
      return pb.collection('templates').create<Template>({
        ...input,
        userId,
      })
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.templates })
    },
  })
}

export function useUpdateTemplate() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (vars: {
      id: string
      input: Partial<TemplateInput>
    }) => pb.collection('templates').update<Template>(vars.id, vars.input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.templates })
    },
  })
}

export function useDeleteTemplate() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (id: string) => {
      await pb.collection('templates').delete(id)
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.templates })
    },
  })
}
