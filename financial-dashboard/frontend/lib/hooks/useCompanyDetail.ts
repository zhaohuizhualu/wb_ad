'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  getCompanies,
  getMetrics,
  getQuarterlyMetrics,
  getBusinessUpdates,
  refreshCompanyData,
  Company,
  CoreMetric,
  QuarterlyMetric,
  BusinessUpdate,
} from '@/lib/api'

/**
 * 公司详情页的数据加载逻辑。
 *
 * 从 app/company/[code]/page.tsx 抽出（原 72-171 行）。拆出来的理由不是
 * 「文件太长」，而是这段逻辑有三条容易改错的分支，而它们此前一条测试都没有：
 *
 * 1. **无数据自动拉取**：年度指标为空且公司存在时，先调 refreshCompanyData，
 *    再重新拉三份数据。注意这里刻意不用 Promise.all 包住 refresh——refresh
 *    必须先完成，否则拿到的是刷新前的旧数据。
 * 2. **失败降级**：季度数据与业绩速报的失败被单独吞掉（.catch(() => [])），
 *    不能让它们的失败影响主流程，页面上「没有季度数据」是可接受的。
 * 3. **竞态保护**：active 标记。用户快速切换公司时，先发的请求可能后到，
 *    没有这个标记会把旧公司的数据写进新页面。
 *
 * 行为与拆分前逐字一致，包括错误文案。
 */
export function useCompanyDetail(code: string) {
  const [company, setCompany] = useState<Company | null>(null)
  const [metrics, setMetrics] = useState<CoreMetric[]>([])
  const [quarterly, setQuarterly] = useState<QuarterlyMetric[]>([])
  const [businessUpdates, setBusinessUpdates] = useState<BusinessUpdate[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [autoFetching, setAutoFetching] = useState(false)
  const [error, setError] = useState('')
  const [refreshMsg, setRefreshMsg] = useState('')

  useEffect(() => {
    let active = true

    const load = async () => {
      setLoading(true)
      setError('')
      try {
        const [companies, annualMetrics] = await Promise.all([
          getCompanies(),
          getMetrics(code),
        ])
        if (!active) return

        const foundCompany = companies.find((item) => item.code === code) ?? null
        setCompany(foundCompany)
        // 接口返回新→旧，页面统一按旧→新展示
        setMetrics([...annualMetrics].reverse())

        // 如果没有年度财务数据，自动触发数据加载
        if (annualMetrics.length === 0 && foundCompany) {
          if (active) {
            setAutoFetching(true)
          }
          try {
            const result = await refreshCompanyData(code)
            if (!active) return
            // 重新拉取数据
            const [refreshedMetrics, quarterlyMetrics, updates] = await Promise.all([
              getMetrics(code),
              getQuarterlyMetrics(code).catch(() => [] as QuarterlyMetric[]),
              getBusinessUpdates(code).catch(() => [] as BusinessUpdate[]),
            ])
            if (active) {
              setMetrics([...refreshedMetrics].reverse())
              setQuarterly(quarterlyMetrics)
              setBusinessUpdates(updates)
              if (refreshedMetrics.length === 0) {
                setError('未能获取到财务数据，请稍后手动刷新重试')
              }
            }
          } catch (fetchErr) {
            console.error('自动拉取财务数据失败:', fetchErr)
            if (active) {
              setError('财务数据自动加载失败，请稍后点击「刷新数据」重试')
            }
          } finally {
            if (active) setAutoFetching(false)
          }
        } else {
          const [quarterlyMetrics, updates] = await Promise.all([
            getQuarterlyMetrics(code).catch(() => [] as QuarterlyMetric[]),
            getBusinessUpdates(code).catch(() => [] as BusinessUpdate[]),
          ])
          if (active) {
            setQuarterly(quarterlyMetrics)
            setBusinessUpdates(updates)
          }
        }
      } catch (err) {
        console.error('获取数据失败:', err)
        if (active) setError('财务数据加载失败，请稍后重试')
      } finally {
        if (active) setLoading(false)
      }
    }

    load()
    return () => {
      active = false
    }
  }, [code])

  const handleRefresh = useCallback(async () => {
    setRefreshing(true)
    setRefreshMsg('')
    setError('')
    try {
      const result = await refreshCompanyData(code)
      setRefreshMsg(
        result.message +
          ' (年度' +
          result.annual_records +
          '条 / 季度' +
          result.quarter_records +
          '条)'
      )
      // 刷新页面数据
      const [companies, annualMetrics] = await Promise.all([
        getCompanies(),
        getMetrics(code),
      ])
      setCompany(companies.find((item) => item.code === code) ?? null)
      setMetrics([...annualMetrics].reverse())
      const [quarterlyMetrics, updates] = await Promise.all([
        getQuarterlyMetrics(code).catch(() => []),
        getBusinessUpdates(code).catch(() => []),
      ])
      setQuarterly(quarterlyMetrics)
      setBusinessUpdates(updates)
    } catch (err) {
      console.error('刷新数据失败:', err)
      setError('数据更新失败: ' + (err instanceof Error ? err.message : String(err)))
    } finally {
      setRefreshing(false)
    }
  }, [code])

  return {
    company,
    metrics,
    quarterly,
    businessUpdates,
    loading,
    refreshing,
    autoFetching,
    error,
    refreshMsg,
    handleRefresh,
  }
}
