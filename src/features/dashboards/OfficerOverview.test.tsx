import { beforeEach, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import OfficerOverview from './OfficerOverview'

const state = vi.hoisted(() => ({ loading: false, error: false, areaError: false, areaLoading: false,
  historyError: false, historyLoading: false, lines: [] as Array<{materialId: string; materialName: string; unit: string; required: number; confirmedAvailable: number; shortage: number; pledged: number}>, retry: vi.fn() }))
vi.mock('./api', () => ({
  useDashboardData: () => ({ areas: [{id:'a',name:'Khu test'}], coverage: {total:1}, communityNameById: new Map(),
    isPending: state.areaLoading, isError: state.areaError, refetch: state.retry }),
  useMaterialDashboard: () => ({ data: { lines: state.lines, purchases: {pendingApproval:0,inProgress:0,completed:0,rejected:0}, donations:{} },
    isPending: state.loading, isError: state.error, refetch: state.retry }),
}))
vi.mock('@tanstack/react-query', () => ({ useQueries: () => state.lines.map(() => ({ data: [], isPending: state.historyLoading, isError: state.historyError, refetch: state.retry })) }))
const show = () => render(<MemoryRouter><OfficerOverview /></MemoryRouter>)
beforeEach(() => { Object.assign(state, {loading:false,error:false,areaError:false,areaLoading:false,historyError:false,historyLoading:false,lines:[]}); vi.clearAllMocks() })
const line = (id: string, unit: string, quantity: number) => ({materialId:id, materialName:'Vật tư '+id, unit, required:0, confirmedAvailable:quantity,shortage:0,pledged:0})

it('40 m is one material, not forty items; stock keeps its unit', () => {
  state.lines = [line('cable','m',40)]
  show()
  const kpi = screen.getByText('Mặt hàng', {exact:true}).closest('section')
  expect(kpi?.textContent).toContain('1')
  expect(screen.queryByText('40 cái')).toBeNull()
  expect(document.getElementById('mo-chart-stock')?.textContent).toContain('m')
})
it.each(['error','areaError'] as const)('API %s shows an error instead of confirmed zero KPIs', async (key) => {
  state[key] = true
  show()
  expect(screen.getByRole('alert').textContent).toContain('Không tải được dữ liệu dashboard')
  expect(document.getElementById('mo-chart-stock')).toBeNull()
  await userEvent.click(screen.getByRole('button', {name:'Thử lại'}))
  expect(state.retry).toHaveBeenCalledTimes(1)
})
it('loading does not display zero data as a completed result', () => {
  state.loading = true; show()
  expect(screen.getByText('Đang tải…')).toBeDefined()
  expect(document.getElementById('mo-chart-stock')).toBeNull()
})
it('genuine empty data still renders an empty dashboard', () => {
  show(); expect(document.getElementById('mo-chart-stock')).not.toBeNull()
  expect(screen.queryByRole('alert')).toBeNull()
})
it('history errors are shown instead of an empty weekly chart', () => {
  state.lines = [line('cable','m',40)]; state.historyError = true; show()
  expect(screen.getByRole('alert').textContent).toContain('Không tải được lịch sử nhập kho')
})
it('different units can be selected without adding their quantities together', async () => {
  state.lines = [line('cable','m',40),line('cement','bao',5)]; show()
  const select = screen.getByRole('combobox', {name:'Đơn vị nhập kho'}) as HTMLSelectElement
  expect(Array.from(select.options).map(o=>o.value)).toEqual(['m','bao'])
  await userEvent.selectOptions(select,'bao'); expect(select.value).toBe('bao')
})
