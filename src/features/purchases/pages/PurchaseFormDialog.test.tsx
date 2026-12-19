import { fireEvent, render, screen } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import { ToastProvider } from '@/components/ui/toast'
import { PurchaseFormDialog } from './PurchaseFormDialog'

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }))
vi.mock('@/features/areas/api', () => ({ useMyOfficerAreas: () => ({ data: [] }) }))
vi.mock('@/features/materials/api', () => ({
  useMaterialCatalog: () => ({ data: { data: [] } }),
  useWorkAreaShortages: () => ({ data: [] }),
}))
vi.mock('../api', () => ({
  useCreatePurchaseRequest: () => ({ mutateAsync: vi.fn() }),
  useUpdatePurchaseRequest: () => ({ mutateAsync: vi.fn() }),
}))

test('bấm ngoài không mở xác nhận bỏ thay đổi; Esc vẫn đi qua xác nhận', () => {
  const onClose = vi.fn()
  render(<ToastProvider><PurchaseFormDialog onClose={onClose} /></ToastProvider>)
  const reason = screen.getAllByRole('textbox')[0] as HTMLTextAreaElement
  fireEvent.change(reason, { target: { value: 'Cần thêm dây điện' } })
  fireEvent.click(screen.getByRole('dialog'))
  expect(onClose).not.toHaveBeenCalled()
  expect(screen.getAllByRole('dialog')).toHaveLength(1)
  expect(reason.value).toBe('Cần thêm dây điện')
  fireEvent.keyDown(window, { key: 'Escape' })
  expect(onClose).not.toHaveBeenCalled()
  expect(screen.getAllByRole('dialog')).toHaveLength(2)
})
