'use client'

import { useEffect, useState } from 'react'
import {
  getDividendYieldHistory,
  type DividendYieldResponse,
} from '@/lib/api'

/**
 * 加载公司历年股息率。
 *
 * enabled=false（港美股）时不发请求——数据源只有 A 股，避免无意义请求。
 * 请求失败静默降级：股息率是附加图表，不能让它拖垮公司详情页主流程。
 * active 标记做竞态保护：快速切换公司时，先发的请求不会覆盖新公司数据。
 */
export function useDividendYield(code: string, enabled: boolean) {
  const [data, setData] = useState<DividendYieldResponse | null>(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!enabled) {
      setData(null)
      setLoading(false)
      return
    }

    let active = true
    setLoading(true)
    getDividendYieldHistory(code)
      .then((result) => {
        if (active) setData(result)
      })
      .catch((error) => {
        console.error('获取历年股息率失败:', error)
        if (active) setData(null)
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [code, enabled])

  return { data, loading }
}
