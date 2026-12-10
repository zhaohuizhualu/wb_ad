'use client'

import { useState } from 'react'
import type { DecisionLog } from '@/lib/api'

/**
 * 单条决策日志卡片。
 *
 * 四个字段对应买入前的四问：为什么买、值多少、什么情况卖、事后复盘。
 * 展示态只在有内容时渲染对应段落——空字段不占位，避免一张卡片里
 * 全是「（空）」。全部为空时给一句引导，而不是留白。
 */

export const ACTION_COLORS: Record<string, string> = {
  '买入': 'bg-red-100 text-red-700',
  '加仓': 'bg-orange-100 text-orange-700',
  '减仓': 'bg-blue-100 text-blue-700',
  '清仓': 'bg-gray-200 text-gray-700',
  '观察': 'bg-purple-100 text-purple-700',
  '复盘': 'bg-green-100 text-green-700',
}

export default function LogCard({
  log,
  onDelete,
  onUpdate,
}: {
  log: DecisionLog
  onDelete: (id: number) => void
  onUpdate: (id: number, data: Partial<DecisionLog>) => Promise<void>
}) {
  const [editing, setEditing] = useState(false)
  const [thesis, setThesis] = useState(log.thesis || '')
  const [valuation, setValuation] = useState(log.valuation || '')
  const [sellCondition, setSellCondition] = useState(log.sell_condition || '')
  const [review, setReview] = useState(log.review || '')
  const [saving, setSaving] = useState(false)

  const handleSave = async () => {
    setSaving(true)
    try {
      await onUpdate(log.id, { thesis, valuation, sell_condition: sellCondition, review })
      setEditing(false)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="rounded-lg border border-gray-200 bg-white p-5 shadow-sm">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span className="text-lg font-bold text-gray-900">{log.name}</span>
          <span className="text-sm text-gray-400">{log.code}</span>
          <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${ACTION_COLORS[log.action] || 'bg-gray-100 text-gray-600'}`}>
            {log.action}
          </span>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-sm text-gray-500">{log.log_date}</span>
          {!editing && (
            <>
              <button onClick={() => setEditing(true)} className="text-sm text-blue-600 hover:underline">
                编辑
              </button>
              <button onClick={() => onDelete(log.id)} className="text-sm text-red-500 hover:underline">
                删除
              </button>
            </>
          )}
        </div>
      </div>

      {editing ? (
        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-500">为什么买（生意模式一句话）</label>
            <textarea value={thesis} onChange={(e) => setThesis(e.target.value)} rows={2}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none" />
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-500">我的估值（毛估估）</label>
              <textarea value={valuation} onChange={(e) => setValuation(e.target.value)} rows={2}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-500">什么情况下卖</label>
              <textarea value={sellCondition} onChange={(e) => setSellCondition(e.target.value)} rows={2}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none" />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-500">复盘 / 假设对照检查</label>
            <textarea value={review} onChange={(e) => setReview(e.target.value)} rows={3}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none" />
          </div>
          <div className="flex gap-2">
            <button onClick={handleSave} disabled={saving}
              className="rounded-lg bg-blue-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50">
              {saving ? '保存中...' : '保存'}
            </button>
            <button onClick={() => setEditing(false)}
              className="rounded-lg bg-gray-100 px-4 py-1.5 text-sm font-medium text-gray-600 hover:bg-gray-200">
              取消
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          {log.thesis && (
            <div>
              <div className="text-xs font-medium text-gray-400">为什么买</div>
              <p className="text-sm leading-relaxed text-gray-800">{log.thesis}</p>
            </div>
          )}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {log.valuation && (
              <div>
                <div className="text-xs font-medium text-gray-400">我的估值</div>
                <p className="text-sm leading-relaxed text-gray-800">{log.valuation}</p>
              </div>
            )}
            {log.sell_condition && (
              <div>
                <div className="text-xs font-medium text-gray-400">卖出条件</div>
                <p className="text-sm leading-relaxed text-gray-800">{log.sell_condition}</p>
              </div>
            )}
          </div>
          {log.review && (
            <div className="rounded-lg bg-amber-50 p-3">
              <div className="text-xs font-medium text-amber-600">复盘</div>
              <p className="text-sm leading-relaxed text-gray-800">{log.review}</p>
            </div>
          )}
          {!log.thesis && !log.valuation && !log.sell_condition && !log.review && (
            <p className="text-sm text-gray-300">（内容为空，点击编辑补充）</p>
          )}
        </div>
      )}
    </div>
  )
}
