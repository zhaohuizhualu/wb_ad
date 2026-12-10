'use client'

import { useEffect, useState, useRef, useCallback } from 'react'
import Link from 'next/link'
import {
  getPortfolio,
  addPortfolioItem,
  updatePortfolioItem,
  deletePortfolioItem,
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
import { getDividends, Dividend } from '@/lib/api'
import {
  MARKET_OPTIONS,
  calcMarketValue,
  formatCurrency,
  formatNumber,
  formatShares,
  getMarketCurrency,
  profitColor,
  round2,
} from '@/lib/portfolio-format'
import {
  calcClosedTotals,
  calcDividendTotals,
  calcOptionSummary,
  calcStockSummary,
  groupAndSortByMarketValue,
  groupByMarket,
} from '@/lib/portfolio-calc'
import NotesCell from '@/components/portfolio/NotesCell'
import ClosedStockForm from '@/components/portfolio/ClosedStockForm'
import ClosedOptionForm from '@/components/portfolio/ClosedOptionForm'
import ClosedStockTable from '@/components/portfolio/ClosedStockTable'
import ClosedOptionTable from '@/components/portfolio/ClosedOptionTable'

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

  // 行内编辑状态（持仓）
  const [editingId, setEditingId] = useState<number | null>(null)
  const [editShares, setEditShares] = useState('')
  const [editCost, setEditCost] = useState('')
  const [editFee, setEditFee] = useState('')
  const [editNotes, setEditNotes] = useState('')
  const [savingEdit, setSavingEdit] = useState(false)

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

  const handleDelete = async (id: number) => {
    if (!confirm('确定删除这条持仓记录？')) return
    try { await deletePortfolioItem(id); await loadData() } catch { setError('删除失败') }
  }

  const handleEditStart = (item: PortfolioItem) => {
    setEditingId(item.id)
    setEditShares(item.shares !== null ? String(item.shares) : '')
    setEditCost(item.avg_cost !== null ? String(item.avg_cost) : '')
    setEditFee(item.fee !== null ? String(item.fee) : '')
    setEditNotes(item.notes || '')
  }

  const handleEditCancel = () => {
    setEditingId(null); setEditShares(''); setEditCost(''); setEditFee(''); setEditNotes('')
  }

  const handleEditSave = async (id: number) => {
    const sharesNum = parseFloat(editShares)
    const costNum = editCost ? parseFloat(editCost) : undefined
    const feeNum = editFee ? parseFloat(editFee) : undefined
    if (isNaN(sharesNum) || sharesNum < 0) { setError('持仓数量必须为非负数'); return }
    if (editCost && (isNaN(costNum!) || costNum! < 0)) { setError('平均成本必须为非负数'); return }
    setSavingEdit(true)
    try {
      const payload: { shares?: number; avg_cost?: number; fee?: number; notes?: string } = { shares: sharesNum }
      if (editCost) payload.avg_cost = costNum
      if (editFee) payload.fee = feeNum
      if (editNotes !== undefined) payload.notes = editNotes
      await updatePortfolioItem(id, payload)
      setEditingId(null)
      await loadData()
    } catch (err: any) {
      setError('保存失败: ' + (err?.message || String(err)))
    } finally {
      setSavingEdit(false)
    }
  }

  // 按市场分组，组内按人民币市值降序
  const grouped = groupAndSortByMarketValue(items, summary)
  const closedStocksByMarket = groupByMarket(closedStocks, ['A股', '港股', '美股'])
  const closedOptionsByMarket = groupByMarket(closedOptions, ['美股', '港股'])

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

  const marketOrder = ['A股', '港股', '美股']

  return (
    <main className="min-h-screen bg-gray-50">
      <div className="mx-auto max-w-6xl px-6 py-8">
        {/* 导航栏 */}
        <div className="mb-6 flex items-center justify-between">
          <Link href="/" className="text-blue-600 hover:underline">← 返回首页</Link>
          <div className="flex gap-3">
            <button onClick={handleRefreshPrices} disabled={refreshing}
              className="rounded-lg bg-green-600 px-4 py-2 text-sm font-medium text-white shadow hover:bg-green-700 disabled:opacity-50">
              {refreshing ? '刷新中...' : '刷新股价'}
            </button>
            <button onClick={() => setShowAddForm(!showAddForm)}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow hover:bg-blue-700">
              {showAddForm ? '取消' : '添加持仓'}
            </button>
          </div>
        </div>

        <header className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900">我的资产</h1>
          <p className="mt-1 text-sm text-gray-500">
            根据最新实时价格计算持仓市值 · 支持 A股/港股/美股
          </p>
        </header>

        {error && (
          <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
        )}

        {/* ===== 持仓部分总览 ===== */}
        <div className="mb-4">
          <h2 className="mb-3 text-lg font-bold text-gray-800">持仓</h2>
          {summary && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
              <div className="rounded-lg bg-white p-5 shadow">
                <div className="text-sm text-gray-500">总资产（人民币）</div>
                <div className="mt-1 text-2xl font-bold text-gray-900">{formatCurrency(summary.grand_total)}</div>
              </div>
              <div className="rounded-lg bg-white p-5 shadow">
                <div className="text-sm text-gray-500">总成本（人民币）</div>
                <div className="mt-1 text-2xl font-bold text-gray-900">{formatCurrency(summary.grand_cost)}</div>
              </div>
              <div className="rounded-lg bg-white p-5 shadow">
                <div className="text-sm text-gray-500">总盈亏</div>
                <div className={`mt-1 text-2xl font-bold ${profitColor(summary.grand_profit_rate)}`}>
                  {formatCurrency(summary.grand_profit)}
                </div>
              </div>
              <div className="rounded-lg bg-white p-5 shadow">
                <div className="text-sm text-gray-500">收益率</div>
                <div className={`mt-1 text-2xl font-bold ${profitColor(summary.grand_profit_rate)}`}>
                  {summary.grand_profit_rate !== null && summary.grand_profit_rate !== undefined
                    ? (summary.grand_profit_rate >= 0 ? '+' : '') + formatNumber(summary.grand_profit_rate, 2) + '%'
                    : '-'}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* ===== 清仓部分总览 ===== */}
        <div className="mb-6">
          <h2 className="mb-3 text-lg font-bold text-gray-800">清仓</h2>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
            <div className="rounded-lg bg-white p-5 shadow">
              <div className="text-sm text-gray-500">总成本（人民币）</div>
              <div className="mt-1 text-2xl font-bold text-gray-900">
                {closedTotalCost > 0 ? formatCurrency(round2(closedTotalCost)) : '-'}
              </div>
            </div>
            <div className="rounded-lg bg-white p-5 shadow">
              <div className="text-sm text-gray-500">总盈亏</div>
              <div className={`mt-1 text-2xl font-bold ${profitColor(closedTotalProfitRate)}`}>
                {closedTotalCost > 0 ? (closedTotalProfit >= 0 ? '+' : '') + formatCurrency(round2(closedTotalProfit)) : '-'}
              </div>
            </div>
            <div className="rounded-lg bg-white p-5 shadow">
              <div className="text-sm text-gray-500">收益率</div>
              <div className={`mt-1 text-2xl font-bold ${profitColor(closedTotalProfitRate)}`}>
                {closedTotalProfitRate !== null ? (closedTotalProfitRate >= 0 ? '+' : '') + formatNumber(closedTotalProfitRate, 2) + '%' : '-'}
              </div>
            </div>
            <div className="rounded-lg bg-white p-5 shadow">
              <div className="text-sm text-gray-500">记录数</div>
              <div className="mt-1 text-2xl font-bold text-gray-900">
                {closedStocks.length + closedOptions.length} 条
                <span className="ml-2 text-sm font-normal text-gray-400">
                  (股票{closedStocks.length} + 期权{closedOptions.length})
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* ===== 股息部分总览 ===== */}
        <div className="mb-6">
          <h2 className="mb-3 text-lg font-bold text-gray-800">股息</h2>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
            <div className="rounded-lg bg-white p-5 shadow">
              <div className="text-sm text-gray-500">累计股息（人民币）</div>
              <div className="mt-1 text-2xl font-bold text-red-700">
                {dividends.length > 0 ? formatCurrency(round2(dividendTotalCny)) : '-'}
              </div>
            </div>
            <div className="rounded-lg bg-white p-5 shadow">
              <div className="text-sm text-gray-500">{currentYear} 年股息（人民币）</div>
              <div className="mt-1 text-2xl font-bold text-red-700">
                {dividends.length > 0 ? formatCurrency(round2(dividendYearCny)) : '-'}
              </div>
            </div>
            <div className="rounded-lg bg-white p-5 shadow">
              <div className="text-sm text-gray-500">股息率（年股息 ÷ 当前市值）</div>
              <div className="mt-1 text-2xl font-bold text-gray-900">
                {dividendYield !== null ? formatNumber(dividendYield, 2) + '%' : '-'}
              </div>
            </div>
            <div className="rounded-lg bg-white p-5 shadow">
              <div className="text-sm text-gray-500">记录数</div>
              <div className="mt-1 text-2xl font-bold text-gray-900">
                {dividends.length} 条
                <span className="ml-2 text-sm font-normal text-gray-400">
                  (A股{dividends.filter(d => d.market === 'A股').length} + 港股{dividends.filter(d => d.market === '港股').length} + 美股{dividends.filter(d => d.market === '美股').length})
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* 汇率信息 */}
        {summary?.exchange_rates && (
          <div className="mb-6 rounded-lg border border-blue-100 bg-blue-50 px-4 py-3 text-sm text-blue-700">
            <span className="font-medium">汇率参考（已用于资产换算）：</span>
            <span className="ml-2">1 USD = {summary.exchange_rates.USD_CNY} CNY</span>
            <span className="ml-3">1 HKD = {summary.exchange_rates.HKD_CNY} CNY</span>
            <span className="ml-3 text-blue-500">更新于 {summary.exchange_rates.updated_at}</span>
          </div>
        )}

        {/* ===== 年度收益率对比 & 透视盈余 ===== */}
        <YtdComparePanel />

        {/* ===== 决策日志 ===== */}
        <DecisionLogPanel portfolioItems={items} />

        {/* 添加表单 — 始终在导航和总览之后渲染，不依赖 items 是否为空 */}
        {showAddForm && (
          <div className="mb-8 rounded-lg border border-blue-200 bg-blue-50 p-6">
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

        {/* ===== 持仓表格 ===== */}
        {loading ? (
          <div className="py-20 text-center text-gray-500">加载中...</div>
        ) : (
          <div className="space-y-4">
            {/* 持仓表格 — 按市场分组 */}
            {items.length === 0 ? (
              <div className="rounded-lg bg-white p-10 text-center text-gray-500 shadow">
                暂无持仓记录，点击右上角「添加持仓」开始配置
              </div>
            ) : (
              marketOrder.map(market => {
                const marketItems = grouped[market] || []

                if (marketItems.length === 0) return null

                // 市场小计：用本市场原币种计算（明细与汇总口径一致）
                const nativeMarketValue = marketItems.reduce((s, i) => s + ((calcMarketValue(i) ?? 0)), 0)
                const nativeCost = marketItems.reduce((s, i) => s + ((i.avg_cost ?? 0) * (i.shares ?? 0)), 0)
                const nativeProfit = nativeMarketValue - nativeCost
                const nativeProfitRate = nativeCost > 0 ? (nativeProfit / nativeCost * 100) : null
                const nativeSymbol = getMarketCurrency(market)

                return (
                  <div key={market} className="rounded-lg bg-white shadow">
                    <div className="flex items-center justify-between border-b border-gray-100 px-6 py-4">
                      <h2 className="text-lg font-bold text-gray-900">{market} 持仓</h2>
                      <div className="flex gap-4 text-sm">
                        <span className="text-gray-500">市值: <span className="font-semibold text-gray-900">{nativeSymbol}{formatNumber(nativeMarketValue, 2)}</span></span>
                        <span className="text-gray-500">成本: <span className="font-semibold text-gray-900">{nativeSymbol}{formatNumber(nativeCost, 2)}</span></span>
                        <span className="text-gray-500">盈亏: <span className={`font-semibold ${profitColor(nativeProfitRate)}`}>{' '}{(nativeProfit >= 0 ? '+' : '')}{nativeSymbol}{formatNumber(nativeProfit, 2)}</span></span>
                        <span className={`font-semibold ${profitColor(nativeProfitRate)}`}>
                          {nativeProfitRate !== null
                            ? (nativeProfitRate >= 0 ? '+' : '') + formatNumber(nativeProfitRate, 2) + '%' : ''}
                        </span>
                      </div>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full">
                        <thead className="bg-gray-50">
                          <tr>
                            <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">代码</th>
                            <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">名称</th>
                            <th className="px-4 py-3 text-right text-xs font-medium uppercase tracking-wider text-gray-500">持仓数量</th>
                            <th className="px-4 py-3 text-right text-xs font-medium uppercase tracking-wider text-gray-500">平均成本</th>
                            <th className="px-4 py-3 text-right text-xs font-medium uppercase tracking-wider text-gray-500">最新价</th>
                            <th className="px-4 py-3 text-right text-xs font-medium uppercase tracking-wider text-gray-500">市值</th>
                            <th className="px-4 py-3 text-right text-xs font-medium uppercase tracking-wider text-gray-500">手续费</th>
                            <th className="px-4 py-3 text-right text-xs font-medium uppercase tracking-wider text-gray-500">盈亏</th>
                            <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">备注</th>
                            <th className="px-4 py-3 text-center text-xs font-medium uppercase tracking-wider text-gray-500">操作</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-200">
                          {marketItems.map((item) => {
                            const isEditing = editingId === item.id
                            const currencySymbol = getMarketCurrency(item.market)
                            const marketValue = calcMarketValue(item)
                            const costValue = item.avg_cost !== null && item.shares !== null ? item.avg_cost * item.shares : null
                            const feeValue = item.fee || 0
                            const profit = marketValue !== null && costValue !== null ? marketValue - costValue - feeValue : null
                            const profitRate = profit !== null && costValue !== null && costValue > 0 ? (profit / costValue) * 100 : null
                            return (
                              <tr key={item.id} className="hover:bg-gray-50">
                                <td className="whitespace-nowrap px-4 py-3 text-sm font-medium text-gray-900">{item.code}</td>
                                <td className="whitespace-nowrap px-4 py-3 text-sm text-gray-700">{item.name}</td>
                                <td className="whitespace-nowrap px-4 py-3 text-right text-sm text-gray-900">
                                  {isEditing ? (
                                    <input type="number" value={editShares} onChange={(e) => setEditShares(e.target.value)} min="0" step="1" autoFocus
                                      className="w-24 rounded border border-gray-300 px-2 py-1 text-right text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500" />
                                  ) : formatShares(item.shares)}
                                </td>
                                <td className="whitespace-nowrap px-4 py-3 text-right text-sm text-gray-900">
                                  {isEditing ? (
                                    <input type="number" value={editCost} onChange={(e) => setEditCost(e.target.value)} min="0" step="0.01"
                                      className="w-24 rounded border border-gray-300 px-2 py-1 text-right text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500" />
                                  ) : (item.avg_cost !== null ? `${currencySymbol}${formatNumber(item.avg_cost, 2)}` : '-')}
                                </td>
                                <td className="whitespace-nowrap px-4 py-3 text-right text-sm text-gray-900">
                                  {item.last_price !== null ? (
                                    <span>{currencySymbol}{formatNumber(item.last_price, 2)}<span className="ml-1 text-xs text-gray-400">({item.last_price_date})</span></span>
                                  ) : '-'}
                                </td>
                                <td className="whitespace-nowrap px-4 py-3 text-right text-sm font-semibold text-gray-900">
                                  {marketValue !== null ? `${currencySymbol}${formatNumber(marketValue, 2)}` : '-'}
                                </td>
                                <td className="whitespace-nowrap px-4 py-3 text-right text-sm text-gray-900">
                                  {isEditing ? (
                                    <input type="number" value={editFee} onChange={(e) => setEditFee(e.target.value)} min="0" step="0.01"
                                      className="w-24 rounded border border-gray-300 px-2 py-1 text-right text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500" />
                                  ) : (item.fee !== null && item.fee !== 0 ? `${currencySymbol}${formatNumber(item.fee, 2)}` : '-')}
                                </td>
                                <td className={`whitespace-nowrap px-4 py-3 text-right text-sm font-semibold ${profitColor(profitRate)}`}>
                                  {profit !== null ? (
                                    <span>{(profit >= 0 ? '+' : '')}{currencySymbol}{formatNumber(Math.abs(profit), 2)}
                                      {profitRate !== null && <span className="ml-1 text-xs">({(profitRate >= 0 ? '+' : '') + formatNumber(profitRate, 2)}%)</span>}
                                    </span>
                                  ) : '-'}
                                </td>
                                <td className="px-4 py-3 text-left text-sm text-gray-700">
                                  {isEditing ? (
                                    <input type="text" value={editNotes} onChange={(e) => setEditNotes(e.target.value)}
                                      placeholder="备注"
                                      className="w-28 rounded border border-gray-300 px-2 py-1 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500" />
                                  ) : <NotesCell notes={item.notes} />}
                                </td>
                                <td className="whitespace-nowrap px-4 py-3 text-center text-sm">
                                  {isEditing ? (
                                    <div className="flex items-center justify-center gap-2">
                                      <button onClick={() => handleEditSave(item.id)} disabled={savingEdit}
                                        className="rounded bg-blue-600 px-2 py-1 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50">{savingEdit ? '保存中' : '保存'}</button>
                                      <button onClick={handleEditCancel}
                                        className="rounded bg-gray-200 px-2 py-1 text-xs font-medium text-gray-700 hover:bg-gray-300">取消</button>
                                    </div>
                                  ) : (
                                    <div className="flex items-center justify-center gap-3">
                                      <button onClick={() => handleEditStart(item)} className="text-blue-600 hover:text-blue-800 hover:underline">编辑</button>
                                      <button onClick={() => handleDelete(item.id)} className="text-red-600 hover:text-red-800 hover:underline">删除</button>
                                    </div>
                                  )}
                                </td>
                              </tr>
                            )
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )
              })
            )}

            {/* ===== 已清仓区域 — 移至底部，取消折叠，带滚动条 ===== */}
            {(closedStocks.length > 0 || closedOptions.length > 0) && (
              <div className="mt-8 space-y-4">
                <h2 className="text-lg font-bold text-gray-800 border-t pt-6">已清仓记录</h2>

                {/* 已清仓股票 — 按市场分组，每个市场一个区块 */}
                {marketOrder.map(market => {
                  const csItems = closedStocksByMarket[market] || []
                  if (csItems.length === 0) return null
                  const s = calcStockSummary(csItems)
                  return (
                    <div key={`cs-${market}`} className="rounded-lg bg-white shadow">
                      <div className="flex items-center justify-between border-b border-gray-100 px-6 py-4">
                        <h3 className="text-base font-bold text-gray-900">{market} 已清仓股票</h3>
                        <div className="flex gap-4 text-sm">
                          <span className="text-gray-500">成本: <span className="font-semibold text-gray-900">{getMarketCurrency(market)}{formatNumber(s.cost, 2)}</span></span>
                          <span className="text-gray-500">盈亏: <span className={`font-semibold ${profitColor(s.profitRate)}`}>{(s.profit >= 0 ? '+' : '-')}{getMarketCurrency(market)}{formatNumber(Math.abs(s.profit), 2)}</span></span>
                          <span className={`font-semibold ${profitColor(s.profitRate)}`}>{s.profitRate !== null ? (s.profitRate >= 0 ? '+' : '') + formatNumber(s.profitRate, 2) + '%' : '-'}</span>
                        </div>
                      </div>
                      <div className="p-3">
                        <ClosedStockForm market={market} onAdded={loadData} />
                        <div className="max-h-[400px] overflow-y-auto rounded border border-gray-100">
                          <ClosedStockTable items={csItems} onDelete={handleDeleteClosedStock} onUpdate={handleUpdateClosedStock} />
                        </div>
                      </div>
                    </div>
                  )
                })}

                {/* 已清仓期权 — 按市场分组，仅美股和港股 */}
                {marketOrder.filter(m => m !== 'A股').map(market => {
                  const coItems = closedOptionsByMarket[market] || []
                  if (coItems.length === 0) return null
                  const s = calcOptionSummary(coItems)
                  return (
                    <div key={`co-${market}`} className="rounded-lg bg-white shadow">
                      <div className="flex items-center justify-between border-b border-gray-100 px-6 py-4">
                        <h3 className="text-base font-bold text-gray-900">{market} 已清仓期权</h3>
                        <div className="flex gap-4 text-sm">
                          <span className="text-gray-500">保证金: <span className="font-semibold text-gray-900">{getMarketCurrency(market)}{formatNumber(s.cost, 2)}</span></span>
                          <span className="text-gray-500">盈亏: <span className={`font-semibold ${profitColor(s.profitRate)}`}>{(s.profit >= 0 ? '+' : '-')}{getMarketCurrency(market)}{formatNumber(Math.abs(s.profit), 2)}</span></span>
                          <span className={`font-semibold ${profitColor(s.profitRate)}`}>{s.profitRate !== null ? (s.profitRate >= 0 ? '+' : '') + formatNumber(s.profitRate, 2) + '%' : '-'}</span>
                        </div>
                      </div>
                      <div className="p-3">
                        <ClosedOptionForm market={market} onAdded={loadData} />
                        <div className="max-h-[400px] overflow-y-auto rounded border border-gray-100">
                          <ClosedOptionTable items={coItems} onDelete={handleDeleteClosedOption} onUpdate={handleUpdateClosedOption} />
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )}

        {/* ===== 股息收入（页面最下方） ===== */}
        <DividendPanel />
      </div>
    </main>
  )
}
