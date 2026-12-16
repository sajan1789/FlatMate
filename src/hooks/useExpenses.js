import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import * as expenseService from '../services/expenseService'
import { PAGE_SIZE } from '../services/expenseQueries'
import { flatKeys } from './useFlats'

export const expenseKeys = {
  all: (flatId) => ['expenses', flatId],
  list: (flatId, scope, filters) => ['expenses', flatId, 'list', scope, filters],
  recent: (flatId) => ['expenses', flatId, 'recent'],
  one: (id) => ['expense', id],
  dashboard: (flatId, today) => ['dashboard', flatId, today],
}

/** Infinite, filterable expense list. `filters` = { category, from, to }. */
export function useExpenseList({ flatId, scope, userId, filters }) {
  return useInfiniteQuery({
    queryKey: expenseKeys.list(flatId, scope, { ...filters, userId: scope === 'mine' ? userId : null }),
    queryFn: ({ pageParam }) => expenseService.listExpenses({ flatId, scope, userId, ...filters, page: pageParam }),
    initialPageParam: 0,
    getNextPageParam: (lastPage, pages) => (lastPage.length === PAGE_SIZE ? pages.length : undefined),
    enabled: Boolean(flatId),
  })
}

export const useRecentExpenses = (flatId, limit = 5) =>
  useQuery({
    queryKey: expenseKeys.recent(flatId),
    queryFn: () => expenseService.listExpenses({ flatId, pageSize: limit }),
    enabled: Boolean(flatId),
  })

export const useFirstExpenseDate = (flatId) =>
  useQuery({ queryKey: [...expenseKeys.all(flatId), 'first-date'], queryFn: () => expenseService.firstExpenseDate(flatId), enabled: Boolean(flatId) })

export const useExpense = (id) =>
  useQuery({ queryKey: expenseKeys.one(id), queryFn: () => expenseService.getExpense(id), enabled: Boolean(id) })

export const useDashboard = (flatId, today) =>
  useQuery({ queryKey: expenseKeys.dashboard(flatId, today), queryFn: () => expenseService.getDashboard({ flatId, today }), enabled: Boolean(flatId) })

/** After any expense change, everything derived from expenses must refresh. */
function useExpenseMutation(mutationFn) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn,
    onSuccess: async (_result, variables) => {
      const flatId = variables.flatId
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['expenses'] }),
        queryClient.invalidateQueries({ queryKey: ['expense'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
        queryClient.invalidateQueries({ queryKey: ['pairs'] }), // who owes whom (now and as of past dates)
        queryClient.invalidateQueries({ queryKey: ['report'] }), // cycle totals
        flatId ? queryClient.invalidateQueries({ queryKey: flatKeys.balances(flatId) }) : queryClient.invalidateQueries({ queryKey: ['balances'] }),
      ])
    },
  })
}

export const useCreateExpense = () => useExpenseMutation(expenseService.createExpense)
export const useUpdateExpense = () => useExpenseMutation(expenseService.updateExpense)
export const useDeleteExpense = () => useExpenseMutation(({ expenseId }) => expenseService.deleteExpense(expenseId))
