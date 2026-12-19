import { useState } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@/components/ui/toast'
import { DonorsDialog } from '@/features/donors/DonorsDialog'
import { DonationFormDialog } from './DonationFormDialog'
import { DirectDonationDialog } from './DirectDonationDialog'

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }))
vi.mock('@/lib/auth', () => ({ useAuth: () => ({ user: { id: 'u1', role: 'PARISH' } }) }))
vi.mock('@/features/areas/api', () => ({
  useAreas: () => ({ data: [] }),
  useScopedAreas: () => ({ data: [] }),
}))
vi.mock('@/features/season/api', () => ({ useSeasons: () => ({ data: [] }) }))
vi.mock('@/features/materials/api', () => ({
  useMaterialCatalog: () => ({ data: { data: [] } }),
  useWorkAreaRequirements: () => ({ data: [] }),
}))
vi.mock('@/features/support/api', () => ({ useSupportRequests: () => ({ data: [] }) }))
vi.mock('@/features/donors/api', () => ({
  useDonors: () => ({ data: [] }),
  useCreateDonor: () => ({ mutateAsync: vi.fn() }),
  useUpdateDonor: () => ({ mutateAsync: vi.fn() }),
}))
vi.mock('../api', () => ({
  useCreateMaterialPledge: () => ({ mutateAsync: vi.fn() }),
  useCreateMonetaryPledge: () => ({ mutateAsync: vi.fn() }),
  useRecordDirectDonation: () => ({ mutateAsync: vi.fn() }),
}))

describe.each([
  ['cam kết đóng góp', DonationFormDialog],
  ['nhận đóng góp trực tiếp', DirectDonationDialog],
  ['nhà tài trợ', DonorsDialog],
] as const)('Nền ngoài form %s', (_, Form) => {
  function Harness() {
    const [open, setOpen] = useState(true)
    return <ToastProvider>{open && <Form open={open} onClose={() => setOpen(false)} />}</ToastProvider>
  }

  it('giữ nội dung đang nhập khi click ngoài; Esc vẫn đóng', () => {
    render(<Harness />)
    const dialog = screen.getByRole('dialog')
    const input = screen.getAllByRole('textbox')[0] as HTMLInputElement
    fireEvent.change(input, { target: { value: 'Thông tin đang nhập' } })
    fireEvent.click(dialog.querySelector('[aria-hidden="true"].absolute.inset-0')!)
    expect(screen.getByRole('dialog')).toBe(dialog)
    expect(input.value).toBe('Thông tin đang nhập')
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})
