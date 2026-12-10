import { describe, it, expect } from 'vitest'
import { roughValuation } from '@/lib/valuation-calc'

/**
 * 毛估估计算。
 *
 * 这是页面上唯一由用户输入驱动的财务计算，也是最容易被「看起来合理」
 * 掩盖错误的地方——结果永远是正数，算错了不会报错，只会给出一个
 * 让用户误判贵贱的安全边际。
 */
describe('roughValuation', () => {
  it('10 年 10% 增速 × 20 倍 PE 的标准算例', () => {
    const r = roughValuation(100, 1000, 10, 20, 10)
    // 100 × 1.1^10 = 259.374
    expect(r.futureProfit).toBeCloseTo(259.374, 3)
    // 259.374 × 20 = 5187.48
    expect(r.intrinsicValue).toBeCloseTo(5187.48, 2)
    // (5187.48 / 1000 - 1) × 100 = (5.18748 - 1) × 100 = 418.748%
    // 注意不是 318%——比值减 1 之后是 4.187 倍，不是 3.187 倍
    expect(r.margin).toBeCloseTo(418.75, 2)
  })

  it('零增长时期末利润等于当前利润', () => {
    const r = roughValuation(100, 1000, 0, 20, 10)
    expect(r.futureProfit).toBe(100)
    expect(r.intrinsicValue).toBe(2000)
    expect(r.margin).toBeCloseTo(100, 5)
  })

  it('负增长时利润衰减', () => {
    const r = roughValuation(100, 1000, -10, 20, 10)
    // 0.9^10 = 0.348678
    expect(r.futureProfit).toBeCloseTo(34.8678, 3)
    expect(r.margin).toBeLessThan(0)
  })

  it('内在价值等于市值时安全边际为零', () => {
    // 100 × 1.1^0 × 10 = 1000 = marketCap
    const r = roughValuation(100, 1000, 10, 10, 0)
    expect(r.intrinsicValue).toBeCloseTo(1000, 5)
    expect(r.margin).toBeCloseTo(0, 5)
  })

  it('持有年数为 0 时退化为「当前利润 × 倍数」', () => {
    const r = roughValuation(50, 800, 25, 16, 0)
    expect(r.futureProfit).toBe(50)
    expect(r.intrinsicValue).toBe(800)
    expect(r.margin).toBeCloseTo(0, 5)
  })

  it('增速 30% 十年会把利润放大 13.8 倍', () => {
    const r = roughValuation(1, 1000, 30, 20, 10)
    expect(r.futureProfit).toBeCloseTo(13.7858, 3)
  })

  it('高估值下安全边际为负', () => {
    // 利润 100、市值 10000、10%×10 年×20 倍 → 内在价值 5187 < 10000
    const r = roughValuation(100, 10000, 10, 20, 10)
    expect(r.margin).toBeLessThan(0)
    expect(r.margin).toBeCloseTo(-48.1, 1)
  })
})
