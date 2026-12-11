import { useQuery } from '@tanstack/react-query'
import { fetchCurrencyRates } from '../currencies'
import { queryKeys } from './keys'

export function useCurrencyRates() {
  return useQuery({
    queryKey: queryKeys.currencyRates,
    queryFn: fetchCurrencyRates,
    staleTime: 60 * 60 * 1000,
  })
}
