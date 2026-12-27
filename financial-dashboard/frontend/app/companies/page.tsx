'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { getCompanies, Company } from '@/lib/api'
import CompanyLogo from '@/components/CompanyLogo'
import AddCompanyModal from '@/components/home/AddCompanyModal'

export default function CompaniesPage() {
  const [companies, setCompanies] = useState<Company[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [showAddForm, setShowAddForm] = useState(false)

  const loadData = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      setCompanies(await getCompanies())
    } catch (err) {
      console.error('加载公司列表失败:', err)
      setError('数据加载失败，请稍后重试')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadData()
  }, [loadData])

  return (
    <main className="site-page min-h-screen">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <header className="mb-6 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">个股分析</h1>
            <p className="mt-1 text-sm text-gray-500">点击公司 logo 查看财务数据与扩展指标</p>
          </div>
          <Link
            href="/analysis"
            className="rounded-lg border border-blue-200 bg-white px-4 py-2 text-sm font-medium text-blue-700 transition hover:border-blue-400 hover:bg-blue-50"
          >
            全站财务分析 · 指标库 →
          </Link>
        </header>

        {loading && <div className="py-20 text-center text-gray-500">加载中...</div>}
        {!loading && error && <div className="py-20 text-center text-red-500">{error}</div>}
        {!loading && !error && (
          <section className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm">
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
              {companies.map((company) => (
                <Link
                  key={company.code}
                  href={`/company/${company.code}`}
                  className="group flex flex-col items-center rounded-2xl border border-gray-100 bg-white px-3 py-6 shadow-sm transition hover:-translate-y-1 hover:border-blue-100 hover:shadow-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  aria-label={`查看${company.name}财务数据`}
                >
                  <CompanyLogo name={company.name} logoUrl={company.logo_url} />
                  <div className="mt-4 text-center text-sm font-semibold text-gray-900 group-hover:text-blue-700">
                    {company.name}
                  </div>
                </Link>
              ))}
              <button
                onClick={() => setShowAddForm(true)}
                className="group flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-gray-200 bg-white px-3 py-6 shadow-sm transition hover:-translate-y-1 hover:border-blue-300 hover:bg-blue-50 hover:shadow-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-blue-100 text-2xl text-blue-600 transition group-hover:bg-blue-200">
                  +
                </div>
                <div className="mt-4 text-center text-sm font-semibold text-gray-500 group-hover:text-blue-700">
                  添加新公司
                </div>
              </button>
            </div>
          </section>
        )}
      </div>

      {showAddForm && (
        <AddCompanyModal
          onClose={() => setShowAddForm(false)}
          onAdded={() => { setShowAddForm(false); loadData() }}
        />
      )}
    </main>
  )
}
