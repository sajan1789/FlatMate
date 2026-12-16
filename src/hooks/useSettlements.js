import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import * as settlementService from '../services/settlementService'
import { flatKeys } from './useFlats'

export const settlementKeys = {
  pairs: (flatId) => ['pairs', flatId],
  list: (flatId) => ['settlements', flatId],
}

/** Pair balances as of the end of `asOf` (e.g. a cycle's opening or closing day). Shares the ['pairs', flatId] prefix, so it refreshes with them. */
export const usePairBalancesAt = (flatId, asOf) =>
  useQuery({ queryKey: [...settlementKeys.pairs(flatId), 'at', asOf], queryFn: () => settlementService.listPairBalancesAt(flatId, asOf), enabled: Boolean(flatId && asOf) })

/** Payments dated within a cycle (or any range). Shares the ['settlements', flatId] prefix. */
export const useSettlementsInRange = (flatId, from, to) =>
  useQuery({ queryKey: [...settlementKeys.list(flatId), 'range', from, to], queryFn: () => settlementService.listSettlementsInRange({ flatId, from, to }), enabled: Boolean(flatId && from && to) })

export const usePairBalances = (flatId) =>
  useQuery({ queryKey: settlementKeys.pairs(flatId), queryFn: () => settlementService.listPairBalances(flatId), enabled: Boolean(flatId) })

export const useSettlementList = (flatId) =>
  useInfiniteQuery({
    queryKey: settlementKeys.list(flatId),
    queryFn: ({ pageParam }) => settlementService.listSettlements({ flatId, page: pageParam }),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => (last.length === settlementService.SETTLEMENT_PAGE_SIZE ? pages.length : undefined),
    enabled: Boolean(flatId),
  })

/** A payment (or a reversal) changes balances, pair debts, the dashboard and the history. */
function useSettlementMutation(mutationFn) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn,
    onSuccess: async (_id, { flatId }) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: flatKeys.balances(flatId) }),
        queryClient.invalidateQueries({ queryKey: settlementKeys.pairs(flatId) }),
        queryClient.invalidateQueries({ queryKey: settlementKeys.list(flatId) }),
        queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
      ])
    },
  })
}

export const useRecordSettlement = () => useSettlementMutation(settlementService.recordSettlement)
export const useReverseSettlement = () => useSettlementMutation(settlementService.reverseSettlement)
