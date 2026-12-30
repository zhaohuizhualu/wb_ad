'use client'

import { useEffect, useState, useRef, useCallback } from 'react'
import Link from 'next/link'
import {
  getPortfolio,
  addPortfolioItem,
  refreshPortfolioPrices,
  getPortfolioSummary,
  stockSearch,
  getClosedStocks,
  updateClosedStock,
  deleteClosedStock,
  getClosedOptions,
  updateClosedOption,
  deleteClosedOption,
  PortfolioItem,
  PortfolioSummary,
  StockSearchResult,
  ClosedStock,
  ClosedOption,
} from '@/lib/api'
import YtdComparePanel from '@/components/YtdComparePanel'
import DecisionLogPanel from '@/components/DecisionLogPanel'
import DividendPanel from '@/components/DividendPanel'
import AccountProfitPanel from '@/components/AccountProfitPanel'
import { getDividends, Dividend } from '@/lib/api'
import { MARKET_OPTIONS } from '@/lib/portfolio-format'
import {
  calcClosedTotals,
  calcDividendTotals,
} from '@/lib/portfolio-calc'
import {
  PORTFOLIO_TABS, resolvePortfolioTab, tabHash,
  type PortfolioTabKey,
} from '@/lib/portfolio-tabs'
import ClosedSummary from '@/components/portfolio/ClosedSummary'
import DividendSummary from '@/components/portfolio/DividendSummary'
import HoldingsSummary from '@/components/portfolio/HoldingsSummary'
import HoldingsTable from '@/components/portfolio/HoldingsTable'
import ClosedStocksSection from '@/components/portfolio/ClosedStocksSection'
import ClosedOptionsSection from '@/components/portfolio/ClosedOptionsSection'
import MarketDistribution from '@/components/portfolio/MarketDistribution'
import InvestmentNotesPanel from '@/components/portfolio/InvestmentNotesPanel'

export default function PortfolioPage() {
  const [summary, setSummary] = useState<PortfolioSummary | null>(null)
  const [items, setItems] = useState<PortfolioItem[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')

  // 已清仓数据
  const [closedStocks, setClosedStocks] = useState<ClosedStock[]>([])
  const [closedOptions, setClosedOptions] = useState<ClosedOption[]>([])

  // 股息数据（顶部合计展示；明细由 DividendPanel 自行加载）
  const [dividends, setDividends] = useState<Dividend[]>([])

  // 当前标签（与 location.hash 同步）
  const [activeTab, setActiveTab] = useState<PortfolioTabKey>('overview')

  // 添加表单
  const [showAddForm, setShowAddForm] = useState(false)
  const [newCode, setNewCode] = useState('')
  const [newName, setNewName] = useState('')
  const [newMarket, setNewMarket] = useState('A股')
  const [newShares, setNewShares] = useState('')
  const [newCost, setNewCost] = useState('')
  const [newFee, setNewFee] = useState('')
  const [newNotes, setNewNotes] = useState('')
  const [adding, setAdding] = useState(false)

  // 搜索联想
  const [searchResults, setSearchResults] = useState<StockSearchResult[]>([])
  const [showSearchDropdown, setShowSearchDropdown] = useState(false)
  const [searchLoading, setSearchLoading] = useState(false)
  const searchTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const dropdownRef = useRef<HTMLDivElement>(null)

  const loadData = async () => {
    setLoading(true)
    setError('')
    try {
      const [sum, list, cs, co, dv] = await Promise.all([
        getPortfolioSummary().catch(() => null),
        getPortfolio().catch(() => []),
        getClosedStocks().catch(() => []),
        getClosedOptions().catch(() => []),
        getDividends().catch(() => []),
      ])
      setSummary(sum)
      setItems(list)
      setClosedStocks(cs)
      setClosedOptions(co)
      setDividends(dv)
    } catch (err) {
      console.error('加载数据失败:', err)
      setError('数据加载失败')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  // 初始标签与 hash 同步；支持浏览器前进/后退与分享链接
  useEffect(() => {
    setActiveTab(resolvePortfolioTab(window.location.hash))
    const onHashChange = () => setActiveTab(resolvePortfolioTab(window.location.hash))
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  const selectTab = (key: PortfolioTabKey) => {
    setActiveTab(key)
    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', tabHash(key))
    }
  }

  // 点击外部关闭搜索下拉
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setShowSearchDropdown(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const handleSearch = useCallback((query: string) => {
    setNewCode(query)
    if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current)
    if (!query.trim() || query.trim().length < 1) {
      setSearchResults([])
      setShowSearchDropdown(false)
      return
    }
    setSearchLoading(true)
    searchTimeoutRef.current = setTimeout(async () => {
      try {
        const results = await stockSearch(query.trim())
        setSearchResults(results.slice(0, 2))
        setShowSearchDropdown(results.length > 0)
      } catch (e) {
        setSearchResults([])
      } finally {
        setSearchLoading(false)
      }
    }, 300)
  }, [])

  const handleCodeBlur = useCallback(async () => {
    setTimeout(async () => {
      if (!newCode.trim() || newName.trim()) return
      try {
        const results = await stockSearch(newCode.trim())
        if (results.length > 0) {
          const exact = results.find(r => r.code === newCode.trim() || r.code.split('.')[0] === newCode.trim())
          const result = exact || results[0]
          setNewName(result.name)
          const mt = result.market_type
          if (mt === '港股') setNewMarket('港股')
          else if (mt === '美股') setNewMarket('美股')
          else setNewMarket('A股')
        }
      } catch (e) {}
    }, 200)
  }, [newCode, newName])

  const selectSearchResult = (result: StockSearchResult) => {
    setNewCode(result.code)
    setNewName(result.name)
    const mt = result.market_type
    if (mt === '港股') setNewMarket('港股')
    else if (mt === '美股') setNewMarket('美股')
    else setNewMarket('A股')
    setShowSearchDropdown(false)
    setSearchResults([])
  }

  const handleRefreshPrices = async () => {
    setRefreshing(true)
    try {
      await refreshPortfolioPrices()
      await loadData()
    } catch (err) {
      console.error('刷新股价失败:', err)
      setError('刷新股价失败')
    } finally {
      setRefreshing(false)
    }
  }

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newCode.trim() || !newName.trim() || !newShares.trim()) return
    setAdding(true)
    try {
      await addPortfolioItem({
        code: newCode.trim(),
        name: newName.trim(),
        market: newMarket,
        shares: parseFloat(newShares),
        avg_cost: newCost ? parseFloat(newCost) : undefined,
        fee: newFee ? parseFloat(newFee) : undefined,
        notes: newNotes || undefined,
      })
      setNewCode(''); setNewName(''); setNewShares(''); setNewCost(''); setNewFee(''); setNewNotes('')
      setShowAddForm(false); setShowSearchDropdown(false)
      await loadData()
    } catch (err: any) {
      setError('添加失败: ' + (err?.message || String(err)))
    } finally {
      setAdding(false)
    }
  }

  const closedTotals = calcClosedTotals(closedStocks, closedOptions, summary)
  const { cost: closedTotalCost, profit: closedTotalProfit, profitRate: closedTotalProfitRate } = closedTotals

  const currentYear = new Date().getFullYear()
  const dividendTotals = calcDividendTotals(dividends, summary, currentYear)
  const dividendTotalCny = dividendTotals.totalCny
  const dividendYearCny = dividendTotals.yearCny
  const dividendYield = dividendTotals.yield

  const handleDeleteClosedStock = async (id: number) => {
    if (!confirm('确定删除这条已清仓股票记录？')) return
    try { await deleteClosedStock(id); await loadData() } catch { setError('删除失败') }
  }

  const handleDeleteClosedOption = async (id: number) => {
    if (!confirm('确定删除这条已清仓期权记录？')) return
    try { await deleteClosedOption(id); await loadData() } catch { setError('删除失败') }
  }

  const handleUpdateClosedStock = async (id: number, data: any) => {
    try { await updateClosedStock(id, data); await loadData() } catch (e: any) { setError('更新失败: ' + (e?.message || String(e))) }
  }

  const handleUpdateClosedOption = async (id: number, data: any) => {
    try { await updateClosedOption(id, data); await loadData() } catch (e: any) { setError('更新失败: ' + (e?.message || String(e))) }
  }

  // 笔记可关联的个股：当前持仓 + 已清仓股票（去重，持仓优先）
  const noteStockOptions = (() => {
    const map = new Map<string, string>()
    for (const item of items) if (item.code) map.set(item.code, item.name)
    for (const stock of closedStocks) {
      if (stock.code && !map.has(stock.code)) map.set(stock.code, stock.name)
    }
    return Array.from(map.entries()).map(([code, name]) => ({ code, name }))
  })()

  const addFormOpen = showAddForm && activeTab === 'holdings'
  const toggleAddForm = () => {
    if (addFormOpen) {
      setShowAddForm(false)
    } else {
      selectTab('holdings')
      setShowAddForm(true)
    }
  }

  return (
    <main className="site-page min-h-screen">
      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
        {/* 导航栏 */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 sm:mb-6">
          <Link href="/" className="text-sm text-blue-600 hover:underline">← 返回首页</Link>
          <div className="flex flex-wrap gap-2">
            <button onClick={handleRefreshPrices} disabled={refreshing}
              className="rounded-lg bg-green-600 px-4 py-2 text-sm font-medium text-white shadow hover:bg-green-700 disabled:opacity-50">
              {refreshing ? '刷新中...' : '刷新股价'}
            </button>
            <button onClick={toggleAddForm}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow hover:bg-blue-700">
              {addFormOpen ? '取消添加' : '添加持仓'}
            </button>
          </div>
        </div>

        <header className="mb-4">
          <h1 className="text-2xl font-bold text-gray-900 sm:text-3xl">我的资产</h1>
          <p className="mt-1 text-sm text-gray-500">
            根据最新实时价格计算持仓市值 · 支持 A股/港股/美股
          </p>
        </header>

        {/* ===== 标签栏：手机横向滚动，桌面常驻顶部 ===== */}
        <div className="sticky top-0 z-20 -mx-4 border-b border-gray-200 bg-gray-50/95 px-4 backdrop-blur sm:-mx-6 sm:px-6">
          <div
            role="tablist"
            aria-label="资产页面分区"
            className="flex gap-1.5 overflow-x-auto py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {PORTFOLIO_TABS.map((t) => (
              <button
                key={t.key}
                role="tab"
                aria-selected={activeTab === t.key}
                data-testid={`portfolio-tab-${t.key}`}
                onClick={() => selectTab(t.key)}
                className={`shrink-0 whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors ${
                  activeTab === t.key
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-gray-600 hover:bg-white hover:text-gray-900'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
        )}

        {/* ===== 总览：三大摘要 + 市场分布 ===== */}
        {activeTab === 'overview' && (
          <div data-testid="tab-panel-overview" className="mt-5 space-y-6">
            <section>
              <h2 className="mb-3 text-lg font-bold text-gray-800">持仓</h2>
              <HoldingsSummary summary={summary} />
            </section>

            <section>
              <h2 className="mb-3 text-lg font-bold text-gray-800">清仓</h2>
              <ClosedSummary
                closedStocks={closedStocks}
                closedOptions={closedOptions}
                totals={closedTotals}
              />
            </section>

            <section>
              <h2 className="mb-3 text-lg font-bold text-gray-800">股息</h2>
              <DividendSummary
                dividends={dividends}
                totalCny={dividendTotalCny}
                yearCny={dividendYearCny}
                yieldPct={dividendYield}
                currentYear={currentYear}
              />
            </section>

            <section className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm sm:p-6">
              <h2 className="mb-3 text-lg font-bold text-gray-800">市场分布</h2>
              <MarketDistribution items={items} summary={summary} />
            </section>

            {summary?.exchange_rates && (
              <div className="rounded-lg border border-blue-100 bg-blue-50 px-4 py-3 text-sm text-blue-700">
                <span className="font-medium">汇率参考（已用于资产换算）：</span>
                <span className="ml-2 inline-block">1 USD = {summary.exchange_rates.USD_CNY} CNY</span>
                <span className="ml-3 inline-block">1 HKD = {summary.exchange_rates.HKD_CNY} CNY</span>
                <span className="ml-3 inline-block text-blue-500">更新于 {summary.exchange_rates.updated_at}</span>
              </div>
            )}
          </div>
        )}

        {/* ===== 持仓明细 + 添加表单 ===== */}
        {activeTab === 'holdings' && (
          <div data-testid="tab-panel-holdings" className="mt-5 space-y-4">
            {showAddForm && (
              <div className="rounded-lg border border-blue-200 bg-blue-50 p-4 sm:p-6">
                <h2 className="mb-4 text-lg font-semibold text-gray-900">添加持仓</h2>
                <form onSubmit={handleAdd} className="grid grid-cols-1 gap-4 md:grid-cols-6">
                  <div className="relative md:col-span-2" ref={dropdownRef}>
                    <label className="mb-1 block text-sm font-medium text-gray-700">股票代码或名称</label>
                    <input type="text" value={newCode} onChange={(e) => handleSearch(e.target.value)} onBlur={handleCodeBlur}
                      placeholder="输入代码或名称，如 600519 或 茅台" required autoComplete="off"
                      className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500" />
                    {showSearchDropdown && searchResults.length > 0 && (
                      <div className="absolute z-20 mt-1 w-full rounded-lg border border-gray-200 bg-white py-1 shadow-lg">
                        {searchResults.map((result, idx) => (
                          <button key={idx} type="button" onClick={() => selectSearchResult(result)}
                            className="flex w-full items-center justify-between px-4 py-2.5 text-left text-sm hover:bg-blue-50">
                            <span><span className="font-semibold text-gray-900">{result.name}</span><span className="ml-2 text-gray-500">{result.code}</span></span>
                            <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600">{result.market_type}</span>
                          </button>
                        ))}
                      </div>
                    )}
                    {searchLoading && <div className="absolute right-3 top-8 text-xs text-gray-400">搜索中...</div>}
                    <p className="mt-1 text-xs text-gray-500">A股可省略后缀（如 600519 自动识别为沪市），港股/美股建议带后缀</p>
                  </div>
                  <div className="md:col-span-1">
                    <label className="mb-1 block text-sm font-medium text-gray-700">股票名称</label>
                    <input type="text" value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="如: 贵州茅台" required
                      className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500" />
                  </div>
                  <div className="md:col-span-1">
                    <label className="mb-1 block text-sm font-medium text-gray-700">市场</label>
                    <select value={newMarket} onChange={(e) => setNewMarket(e.target.value)}
                      className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500">
                      {MARKET_OPTIONS.map((m) => <option key={m} value={m}>{m}</option>)}
                    </select>
                  </div>
                  <div className="md:col-span-1">
                    <label className="mb-1 block text-sm font-medium text-gray-700">持仓数量</label>
                    <input type="number" value={newShares} onChange={(e) => setNewShares(e.target.value)} placeholder="100" required min="0" step="1"
                      className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500" />
                  </div>
                  <div className="md:col-span-1">
                    <label className="mb-1 block text-sm font-medium text-gray-700">平均成本</label>
                    <input type="number" value={newCost} onChange={(e) => setNewCost(e.target.value)} placeholder="可选" min="0" step="0.01"
                      className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500" />
                  </div>
                  <div className="md:col-span-1">
                    <label className="mb-1 block text-sm font-medium text-gray-700">手续费</label>
                    <input type="number" value={newFee} onChange={(e) => setNewFee(e.target.value)} placeholder="可选" min="0" step="0.01"
                      className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500" />
                  </div>
                  <div className="md:col-span-2">
                    <label className="mb-1 block text-sm font-medium text-gray-700">备注</label>
                    <input type="text" value={newNotes} onChange={(e) => setNewNotes(e.target.value)} placeholder="可选"
                      className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500" />
                  </div>
                  <div className="md:col-span-6 flex justify-end">
                    <button type="submit" disabled={adding}
                      className="rounded-lg bg-blue-600 px-6 py-2 text-sm font-medium text-white shadow hover:bg-blue-700 disabled:opacity-50">
                      {adding ? '添加中...' : '确认添加'}
                    </button>
                  </div>
                </form>
              </div>
            )}

            {loading ? (
              <div className="py-20 text-center text-gray-500">加载中...</div>
            ) : items.length === 0 ? (
              <div className="rounded-lg bg-white p-10 text-center text-gray-500 shadow">
                暂无持仓记录，点击右上角「添加持仓」开始配置
              </div>
            ) : (
              <HoldingsTable items={items} summary={summary} onChanged={loadData} onError={setError} />
            )}
          </div>
        )}

        {/* ===== 清仓 ===== */}
        {activeTab === 'closed' && (
          <div data-testid="tab-panel-closed" className="mt-5 space-y-6">
            <ClosedSummary
              closedStocks={closedStocks}
              closedOptions={closedOptions}
              totals={closedTotals}
            />
            {loading ? (
              <div className="py-20 text-center text-gray-500">加载中...</div>
            ) : closedStocks.length === 0 && closedOptions.length === 0 ? (
              <div className="rounded-lg bg-white p-10 text-center text-gray-500 shadow">暂无清仓记录</div>
            ) : (
              <div className="space-y-4">
                {closedStocks.length > 0 && (
                  <ClosedStocksSection
                    items={closedStocks}
                    summary={summary}
                    onChanged={loadData}
                    onDelete={handleDeleteClosedStock}
                    onUpdate={handleUpdateClosedStock}
                  />
                )}
                {closedOptions.length > 0 && (
                  <ClosedOptionsSection
                    items={closedOptions}
                    summary={summary}
                    onChanged={loadData}
                    onDelete={handleDeleteClosedOption}
                    onUpdate={handleUpdateClosedOption}
                  />
                )}
              </div>
            )}
          </div>
        )}

        {/* ===== 股息 ===== */}
        {activeTab === 'dividends' && (
          <div data-testid="tab-panel-dividends" className="mt-5 space-y-6">
            <DividendSummary
              dividends={dividends}
              totalCny={dividendTotalCny}
              yearCny={dividendYearCny}
              yieldPct={dividendYield}
              currentYear={currentYear}
            />
            <DividendPanel
              items={dividends}
              summary={summary}
              loading={loading}
              onChanged={loadData}
            />
          </div>
        )}

        {/* ===== 分析：年度对比 + 决策日志 ===== */}
        {activeTab === 'analysis' && (
          <div data-testid="tab-panel-analysis" className="mt-5 space-y-6">
            <YtdComparePanel />
            <DecisionLogPanel portfolioItems={items} />
          </div>
        )}

        {/* ===== 投资笔记 ===== */}
        {activeTab === 'notes' && (
          <div className="mt-5 space-y-6">
            <div data-testid="tab-panel-notes" className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm sm:p-6">
              <InvestmentNotesPanel stockOptions={noteStockOptions} />
            </div>
            {/* ===== 账户收益 ===== */}
            <AccountProfitPanel />
          </div>
        )}
      </div>
    </main>
  )
}
