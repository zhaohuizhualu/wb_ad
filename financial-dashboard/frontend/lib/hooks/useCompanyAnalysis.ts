'use client'

import { useEffect, useState } from 'react'
import { getAnalysisCompany, type CompanyMetricItem } from '@/lib/api/analysis'

interface State {
  annual: CompanyMetricItem[]
  quarterly: CompanyMetricItem[]
  loading: boolean
}

/**
 * 公司页「其他指标趋势」的数据源：年度先到位，季度随后补齐。
 * 季度接口失败只影响季度切换，不拖垮年度指标选择。
 */
export function useCompanyAnalysis(code: string): State {
  const [state, setState] = useState<State>({ annual: [], quarterly: [], loading: true })

  useEffect(() => {
    let active = true
    setState({ annual: [], quarterly: [], loading: true })

    getAnalysisCompany(code)
      .then((res) => {
        if (active) setState((prev) => ({ ...prev, annual: res.metrics || [] }))
      })
      .catch(() => {
        if (active) setState((prev) => ({ ...prev, annual: [] }))
      })
      .finally(() => {
        if (active) setState((prev) => ({ ...prev, loading: false }))
      })

    getAnalysisCompany(code, 'quarterly')
      .then((res) => {
        if (active) setState((prev) => ({ ...prev, quarterly: res.metrics || [] }))
      })
      .catch(() => {
        if (active) setState((prev) => ({ ...prev, quarterly: [] }))
      })

    return () => {
      active = false
    }
  }, [code])

  return state
}
