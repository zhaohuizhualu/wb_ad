'use client'

import { useEffect, useState, useCallback } from 'react'
import {
  getDecisionLogs,
  addDecisionLog,
  updateDecisionLog,
  deleteDecisionLog,
  DecisionLog,
  PortfolioItem,
} from '@/lib/api'

const ACTIONS = ['买入', '加仓', '减仓', '清仓', '观察', '复盘']

const ACTION_COLORS: Record<string, string> = {
  '买入': 'bg-red-100 text-red-700',
  '加仓': 'bg-orange-100 text-orange-700',
  '减仓': 'bg-blue-100 text-blue-700',
  '清仓': 'bg-gray-200 text-gray-700',
  '观察': 'bg-purple-100 text-purple-700',
  '复盘': 'bg-green-100 text-green-700',
}

function todayStr(): string {
  return new Date().toISOString().slice(0, 10)
}

/** 单条日志卡片 */
function LogCard({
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

export default function DecisionLogPanel({ portfolioItems }: { portfolioItems: PortfolioItem[] }) {
  const [logs, setLogs] = useState<DecisionLog[]>([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [filterCode, setFilterCode] = useState('')

  // 表单状态
  const [formCode, setFormCode] = useState('')
  const [formAction, setFormAction] = useState('买入')
  const [formDate, setFormDate] = useState(todayStr())
  const [formThesis, setFormThesis] = useState('')
  const [formValuation, setFormValuation] = useState('')
  const [formSellCondition, setFormSellCondition] = useState('')
  const [formReview, setFormReview] = useState('')
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const data = await getDecisionLogs()
      setLogs(data)
    } catch {
      setLogs([])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!formCode) return
    setSaving(true)
    try {
      const item = portfolioItems.find((p) => p.code === formCode)
      await addDecisionLog({
        code: formCode,
        name: item?.name || formCode,
        action: formAction,
        log_date: formDate,
        thesis: formThesis || undefined,
        valuation: formValuation || undefined,
        sell_condition: formSellCondition || undefined,
        review: formReview || undefined,
      })
      setShowForm(false)
      setFormThesis(''); setFormValuation(''); setFormSellCondition(''); setFormReview('')
      await load()
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id: number) => {
    if (!confirm('确定删除这条决策日志？')) return
    await deleteDecisionLog(id)
    await load()
  }

  const handleUpdate = async (id: number, data: any) => {
    await updateDecisionLog(id, data)
    await load()
  }

  const codes = Array.from(new Set(logs.map((l) => l.code)))
  const filtered = filterCode ? logs.filter((l) => l.code === filterCode) : logs

  return (
    <div className="mb-8">
      <div className="mb-3 flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold text-gray-800">决策日志</h2>
          <p className="text-xs text-gray-400">
            记录当初买入的理由与估值，日后用财报数据对照检验——这是价值投资最核心的复盘资产
          </p>
        </div>
        <button
          onClick={() => setShowForm(!showForm)}
          className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow hover:bg-blue-700"
        >
          {showForm ? '取消' : '写一条'}
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleSubmit} className="mb-4 rounded-lg border border-blue-200 bg-blue-50 p-5">
          <div className="mb-4 grid grid-cols-1 gap-4 md:grid-cols-4">
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">标的</label>
              <select
                value={formCode}
                onChange={(e) => setFormCode(e.target.value)}
                required
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              >
                <option value="">选择持仓标的</option>
                {portfolioItems.map((p) => (
                  <option key={p.code} value={p.code}>
                    {p.name}（{p.code}）
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">操作</label>
              <select
                value={formAction}
                onChange={(e) => setFormAction(e.target.value)}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              >
                {ACTIONS.map((a) => (
                  <option key={a} value={a}>{a}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">日期</label>
              <input
                type="date"
                value={formDate}
                onChange={(e) => setFormDate(e.target.value)}
                required
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>
          <div className="space-y-3">
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">
                为什么买 / 为什么这样操作（生意模式一句话）
              </label>
              <textarea value={formThesis} onChange={(e) => setFormThesis(e.target.value)} rows={2}
                placeholder="例如：高端白酒心智垄断，提价权在手，长期 ROE 30%+"
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none" />
            </div>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">我的估值（毛估估）</label>
                <textarea value={formValuation} onChange={(e) => setFormValuation(e.target.value)} rows={2}
                  placeholder="例如：假设未来10年净利增速8%、20倍PE，毛估估市值约2.4万亿"
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none" />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">什么情况下卖</label>
                <textarea value={formSellCondition} onChange={(e) => setFormSellCondition(e.target.value)} rows={2}
                  placeholder="例如：商业模式被破坏 / 估值超过3万亿 / 找到更好标的"
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none" />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">复盘 / 对照检查（可选）</label>
              <textarea value={formReview} onChange={(e) => setFormReview(e.target.value)} rows={2}
                placeholder="季度财报出来后回来看看：当初的假设还成立吗？"
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none" />
            </div>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="mt-4 rounded-lg bg-blue-600 px-6 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {saving ? '保存中...' : '保存日志'}
          </button>
        </form>
      )}

      {/* 过滤 */}
      {codes.length > 0 && (
        <div className="mb-3 flex flex-wrap gap-2">
          <button
            onClick={() => setFilterCode('')}
            className={`rounded-full px-3 py-1 text-xs font-medium ${filterCode === '' ? 'bg-gray-800 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}
          >
            全部（{logs.length}）
          </button>
          {codes.map((c) => {
            const name = logs.find((l) => l.code === c)?.name || c
            const count = logs.filter((l) => l.code === c).length
            return (
              <button
                key={c}
                onClick={() => setFilterCode(c)}
                className={`rounded-full px-3 py-1 text-xs font-medium ${filterCode === c ? 'bg-gray-800 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}
              >
                {name}（{count}）
              </button>
            )
          })}
        </div>
      )}

      {loading ? (
        <div className="rounded-lg bg-white p-6 text-sm text-gray-400 shadow">加载中...</div>
      ) : filtered.length === 0 ? (
        <div className="rounded-lg bg-white p-8 text-center shadow">
          <p className="text-sm text-gray-400">
            还没有决策日志。买之前先写下来「为什么买、值多少钱、什么情况卖」——
            段永平的建议是：写不出来就先别买。
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((log) => (
            <LogCard key={log.id} log={log} onDelete={handleDelete} onUpdate={handleUpdate} />
          ))}
        </div>
      )}
    </div>
  )
}
