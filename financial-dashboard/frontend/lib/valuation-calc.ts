/**
 * 毛估估计算（段永平式）。
 *
 * 三项输入：未来年增速、合理 PE 倍数、持有年数。
 *
 * 注意口径：netProfit 与 marketCap **必须是同一币种**。调用方要传后端
 * 折算好的 market_cap_in_report_currency（财报货币），因为 PE 倍数本身
 * 与币种无关，混用会让安全边际算出毫无意义的结果。
 */
export type RoughValuationResult = {
  /** 持有期末的净利润 */
  futureProfit: number
  /** 期末净利润 × 合理倍数 */
  intrinsicValue: number
  /** (内在价值 / 当前市值 - 1) × 100，正数代表低估 */
  margin: number
}

export function roughValuation(
  netProfit: number,
  marketCap: number,
  growthPct: number,
  multiple: number,
  years: number
): RoughValuationResult {
  const g = growthPct / 100
  const futureProfit = netProfit * Math.pow(1 + g, years)
  const intrinsicValue = futureProfit * multiple
  // marketCap 为 0 时会产生 Infinity，调用方需先拦截（组件里已判空与 <=0）
  const margin = (intrinsicValue / marketCap - 1) * 100
  return { futureProfit, intrinsicValue, margin }
}
