import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import CompaniesPage from '@/app/companies/page'
import * as api from '@/lib/api'

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>()
  return {
    ...actual,
    getCompanies: vi.fn(),
  }
})

vi.mock('@/components/CompanyLogo', () => ({
  default: ({ name }: { name: string }) => <div>{name} LOGO</div>,
}))
vi.mock('@/components/home/AddCompanyModal', () => ({
  default: () => <div data-testid="add-company-modal" />,
}))

describe('个股分析页', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(api.getCompanies).mockResolvedValue([
      { code: '600519.SH', name: '贵州茅台', logo_url: null } as api.Company,
    ])
  })

  it('展示公司列表与添加公司入口', async () => {
    render(<CompaniesPage />)
    expect(await screen.findByRole('link', { name: '查看贵州茅台财务数据' })).toHaveAttribute(
      'href', '/company/600519.SH',
    )
    expect(screen.getByRole('button', { name: /添加新公司/ })).toBeInTheDocument()
  })
})
