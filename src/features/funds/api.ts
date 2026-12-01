// Sổ quỹ thu/chi của mùa (P1-5) — Reporting.
//   GET  /api/v1/seasons/{id}/fund-ledger?from&to&kind&page&size   (PARISH/LEADER/MO)
//   GET  /api/v1/seasons/{id}/fund-ledger/summary                  (thu − chi = số dư)
//   POST /api/v1/seasons/{id}/fund-ledger                          (PARISH: ghi một khoản)
//   POST /api/v1/seasons/{id}/fund-ledger/{txId}/void              (PARISH: huỷ kèm lý do)
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, apiPaged } from '@/lib/api'

export type FundTransactionKind = 'INCOME' | 'EXPENSE'
export type FundTransactionCategory = 'DONATION' | 'PURCHASE' | 'REFUND' | 'OTHER'

export interface FundTransactionDto {
  id: string
  parishId: string
  seasonId: string
  kind: FundTransactionKind
  category: FundTransactionCategory
  amount: number
  occurredOn: string
  paidByUserId: string
  counterpartyName: string | null
  receiptReference: string | null
  description: string
  createdByUserId: string
  createdAt: string
  isVoided: boolean
  voidedAt: string | null
  voidReason: string | null
  version: number
}

export interface FundLedgerSummaryDto {
  income: number
  expense: number
  balance: number
  entries: number
  voidedEntries: number
}

export interface FundLedgerQuery {
  from?: string
  to?: string
  kind?: FundTransactionKind | ''
  page?: number
  size?: number
}

export interface RecordFundTransactionPayload {
  seasonId: string
  kind: FundTransactionKind
  category: FundTransactionCategory
  amount: number
  occurredOn: string
  paidByUserId: string
  counterpartyName?: string | null
  receiptReference?: string | null
  description: string
}

export const fundLedgerKeys = {
  all: ['fund-ledger'] as const,
  list: (seasonId: string, params: Record<string, unknown>) =>
    ['fund-ledger', 'list', seasonId, params] as const,
  summary: (seasonId: string) => ['fund-ledger', 'summary', seasonId] as const,
}

function buildQuery(params: Record<string, string | number | undefined>): string {
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') query.set(key, String(value))
  }
  const qs = query.toString()
  return qs ? `?${qs}` : ''
}

export function useFundLedger(
  seasonId: string | undefined,
  params: FundLedgerQuery = {},
  options: { enabled?: boolean } = {},
) {
  return useQuery({
    queryKey: fundLedgerKeys.list(seasonId ?? '', params as Record<string, unknown>),
    queryFn: async () => {
      const res = await apiPaged<FundTransactionDto>(
        `/api/v1/seasons/${seasonId}/fund-ledger${buildQuery({
          from: params.from,
          to: params.to,
          kind: params.kind || undefined,
          page: params.page,
          size: params.size,
        })}`,
      )
      return {
        data: res.data,
        page: res.page ?? {
          page: params.page ?? 1,
          size: params.size ?? 20,
          totalItems: res.data.length,
          totalPages: 1,
        },
      }
    },
    enabled: Boolean(seasonId) && (options.enabled ?? true),
  })
}

export function useFundLedgerSummary(seasonId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: fundLedgerKeys.summary(seasonId ?? ''),
    queryFn: () => api<FundLedgerSummaryDto>(`/api/v1/seasons/${seasonId}/fund-ledger/summary`),
    enabled: Boolean(seasonId) && enabled,
  })
}

function useFundMutation<TVariables>(mutationFn: (variables: TVariables) => Promise<unknown>) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: fundLedgerKeys.all })
      // Số dư quỹ nằm trong bản quyết toán → làm mới cả hai.
      void qc.invalidateQueries({ queryKey: ['finance-statement'] })
    },
  })
}

export function useRecordFundTransaction() {
  return useFundMutation((payload: RecordFundTransactionPayload) =>
    api<FundTransactionDto>(`/api/v1/seasons/${payload.seasonId}/fund-ledger`, {
      method: 'POST',
      body: JSON.stringify({
        kind: payload.kind,
        category: payload.category,
        amount: payload.amount,
        occurredOn: payload.occurredOn,
        paidByUserId: payload.paidByUserId,
        counterpartyName: payload.counterpartyName ?? null,
        receiptReference: payload.receiptReference ?? null,
        description: payload.description,
      }),
    }),
  )
}

export function useVoidFundTransaction() {
  return useFundMutation((payload: { seasonId: string; transactionId: string; reason: string }) =>
    api<FundTransactionDto>(
      `/api/v1/seasons/${payload.seasonId}/fund-ledger/${payload.transactionId}/void`,
      { method: 'POST', body: JSON.stringify({ reason: payload.reason }) },
    ),
  )
}
