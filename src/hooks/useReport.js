import { useQuery } from '@tanstack/react-query'
import * as reportService from '../services/reportService'
import { receiptUrl } from '../services/receiptService'

export const useReport = ({ flatId, from, to, category, paidBy, enabled = true }) =>
  useQuery({
    queryKey: ['report', flatId, from, to, category || null, paidBy || null],
    queryFn: () => reportService.getReport({ flatId, from, to, category, paidBy }),
    enabled: Boolean(flatId) && enabled,
  })

/** Signed link for a receipt; refreshed before it expires. */
export const useReceiptUrl = (path) =>
  useQuery({ queryKey: ['receipt', path], queryFn: () => receiptUrl(path), enabled: Boolean(path), staleTime: 240_000, gcTime: 300_000 })
