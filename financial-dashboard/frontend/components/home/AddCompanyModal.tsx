'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { addCompany, stockSearch, StockSearchResult } from '@/lib/api'

export default function AddCompanyModal({
  onClose,
  onAdded,
}: {
  onClose: () => void
  onAdded: () => void
}) {
  const [newCode, setNewCode] = useState('')
  const [newName, setNewName] = useState('')
  const [adding, setAdding] = useState(false)
  const [addError, setAddError] = useState('')

  const [searchResults, setSearchResults] = useState<StockSearchResult[]>([])
  const [showDropdown, setShowDropdown] = useState(false)
  const [searchLoading, setSearchLoading] = useState(false)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const dropdownRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setShowDropdown(false)
      }
    }
    document.addEventListener('mousedown', onClickOutside)
    return () => document.removeEventListener('mousedown', onClickOutside)
  }, [])

  const handleSearch = useCallback((query: string) => {
    setNewCode(query)
    if (timerRef.current) clearTimeout(timerRef.current)
    if (!query.trim()) {
      setSearchResults([])
      setShowDropdown(false)
      return
    }
    setSearchLoading(true)
    timerRef.current = setTimeout(async () => {
      try {
        const results = await stockSearch(query.trim())
        setSearchResults(results.slice(0, 2))
        setShowDropdown(results.length > 0)
      } catch {
        setSearchResults([])
      } finally {
        setSearchLoading(false)
      }
    }, 300)
  }, [])

  const handleBlur = useCallback(async () => {
    setTimeout(async () => {
      if (!newCode.trim() || newName.trim()) return
      try {
        const results = await stockSearch(newCode.trim())
        if (results.length > 0) {
          const exact = results.find(
            (r) => r.code === newCode.trim() || r.code.split('.')[0] === newCode.trim()
          )
          setNewName((exact || results[0]).name)
        }
      } catch {
        // 静默失败
      }
    }, 200)
  }, [newCode, newName])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newCode.trim()) return
    setAdding(true)
    setAddError('')
    try {
      await addCompany({ code: newCode.trim(), name: newName.trim() })
      onAdded()
    } catch (err: any) {
      setAddError('添加失败: ' + (err?.message || String(err)))
    } finally {
      setAdding(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold text-gray-900">添加新公司</h2>
          <button
            onClick={onClose}
            className="text-2xl text-gray-400 hover:text-gray-600"
            aria-label="关闭"
          >
            ×
          </button>
        </div>
        {addError && (
          <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">
            {addError}
          </div>
        )}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="relative" ref={dropdownRef}>
            <label className="mb-1 block text-sm font-medium text-gray-700">
              股票代码 <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              value={newCode}
              onChange={(e) => handleSearch(e.target.value)}
              onBlur={handleBlur}
              placeholder="如: 600519 或 AAPL"
              required
              autoComplete="off"
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
            {showDropdown && searchResults.length > 0 && (
              <div className="absolute z-20 mt-1 w-full rounded-lg border border-gray-200 bg-white py-1 shadow-lg">
                {searchResults.map((result, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      setNewCode(result.code)
                      setNewName(result.name)
                      setShowDropdown(false)
                    }}
                    className="flex w-full items-center justify-between px-4 py-2.5 text-left text-sm hover:bg-blue-50"
                  >
                    <span>
                      <span className="font-semibold text-gray-900">{result.name}</span>
                      <span className="ml-2 text-gray-500">{result.code}</span>
                    </span>
                    <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600">
                      {result.market_type}
                    </span>
                  </button>
                ))}
              </div>
            )}
            {searchLoading && (
              <div className="absolute right-3 top-8 text-xs text-gray-400">搜索中...</div>
            )}
            <p className="mt-1 text-xs text-gray-500">
              A股可省略后缀，美股/港股建议带后缀（如 .O/.HK）
            </p>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">公司名称</label>
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="留空将自动获取"
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={adding}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow hover:bg-blue-700 disabled:opacity-50"
            >
              {adding ? '添加中...' : '确认添加'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
