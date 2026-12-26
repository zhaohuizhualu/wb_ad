'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  getMetricSelection,
  updateMetricSelection,
  type MetricDefinition,
} from '@/lib/api'
import { addMetricSelection, removeMetricSelection } from '@/lib/metric-center'

/**
 * 公司扩展指标配置的加载与保存。
 *
 * 初始加载失败只影响「扩展指标」区，不能让整页失败；
 * 保存失败时保留原选择并给出错误提示，不做乐观更新，避免界面与持久化分叉。
 */
export function useCompanyMetrics(code: string) {
  const [defaultMetrics, setDefaultMetrics] = useState<MetricDefinition[]>([])
  const [optionalMetrics, setOptionalMetrics] = useState<MetricDefinition[]>([])
  const [selected, setSelected] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const codeRef = useRef(code)

  useEffect(() => {
    codeRef.current = code
  }, [code])

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    getMetricSelection(code)
      .then((result) => {
        if (!active) return
        setDefaultMetrics(result.default_metrics)
        setOptionalMetrics(result.optional_metrics)
        setSelected(result.selected)
      })
      .catch((err) => {
        console.error('加载指标配置失败:', err)
        if (!active) return
        setDefaultMetrics([])
        setOptionalMetrics([])
        setSelected([])
        setError('扩展指标加载失败，请稍后重试')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [code])

  const persist = useCallback(
    async (nextKeys: string[]) => {
      const requestCode = code
      setSaving(true)
      setError('')
      try {
        const result = await updateMetricSelection(requestCode, nextKeys)
        if (codeRef.current !== requestCode) return
        setDefaultMetrics(result.default_metrics)
        setOptionalMetrics(result.optional_metrics)
        setSelected(result.selected)
      } catch (err) {
        console.error('保存指标配置失败:', err)
        if (codeRef.current === requestCode) setError('指标保存失败，请重试')
      } finally {
        if (codeRef.current === requestCode) setSaving(false)
      }
    },
    [code]
  )

  const selectMetric = useCallback(
    async (key: string) => {
      await persist(addMetricSelection(selected, key))
    },
    [persist, selected]
  )

  const removeMetric = useCallback(
    async (key: string) => {
      await persist(removeMetricSelection(selected, key))
    },
    [persist, selected]
  )

  return {
    defaultMetrics,
    optionalMetrics,
    selected,
    loading,
    saving,
    error,
    selectMetric,
    removeMetric,
  }
}
