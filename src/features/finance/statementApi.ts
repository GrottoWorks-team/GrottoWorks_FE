// Quyết toán mùa (F-RPT-07) — công bố chi thu.
//   GET  /api/v1/seasons/{id}/finance-statement          (PARISH/LEADER/MO: bản nháp hoặc bản đã chốt)
//   POST /api/v1/seasons/{id}/finance-statement          (PARISH: chốt số tạm)
//   POST /api/v1/seasons/{id}/finance-statement/publish  (PARISH: công bố, khoá số)
//   GET  /api/v1/seasons/{id}/finance-statement/public   (mọi thành viên: bản đã công bố)
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/api'

export type FinanceStatementStatus = 'DRAFT' | 'PUBLISHED'

export interface FinanceStatementLineDto {
  key: string
  amount: number
  note?: string | null
}

export interface FinanceStatementDto {
  id: string | null
  parishId: string
  seasonId: string
  status: FinanceStatementStatus
  isPreview: boolean
  moneyIn: number
  purchaseCost: number
  selfPurchaseCost: number
  parishPurchaseCost: number
  netAmount: number
  fundIncome: number
  fundExpense: number
  fundBalance: number
  lines: FinanceStatementLineDto[]
  note: string | null
  publishedBy: string | null
  publishedAt: string | null
  version: number
}

export const financeStatementKeys = {
  all: ['finance-statement'] as const,
  current: (seasonId: string) => ['finance-statement', 'current', seasonId] as const,
  published: (seasonId: string) => ['finance-statement', 'published', seasonId] as const,
}

export function useFinanceStatement(seasonId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: financeStatementKeys.current(seasonId ?? ''),
    queryFn: () => api<FinanceStatementDto>(`/api/v1/seasons/${seasonId}/finance-statement`),
    enabled: Boolean(seasonId) && enabled,
  })
}

export function usePublishedFinanceStatement(seasonId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: financeStatementKeys.published(seasonId ?? ''),
    queryFn: () => api<FinanceStatementDto>(`/api/v1/seasons/${seasonId}/finance-statement/public`),
    enabled: Boolean(seasonId) && enabled,
    retry: false,
  })
}

function useStatementMutation<TVariables>(mutationFn: (variables: TVariables) => Promise<FinanceStatementDto>) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: financeStatementKeys.all })
    },
  })
}

export function useSaveFinanceDraft() {
  return useStatementMutation((payload: { seasonId: string; note?: string | null }) =>
    api<FinanceStatementDto>(`/api/v1/seasons/${payload.seasonId}/finance-statement`, {
      method: 'POST',
      body: JSON.stringify({ note: payload.note ?? null }),
    }),
  )
}

export function usePublishFinanceStatement() {
  return useStatementMutation((payload: { seasonId: string }) =>
    api<FinanceStatementDto>(`/api/v1/seasons/${payload.seasonId}/finance-statement/publish`, {
      method: 'POST',
      body: JSON.stringify({}),
    }),
  )
}
