/** 指标中心展示纯函数：过滤可选项、维护已选 key 与展示名称。 */
import type { MetricDefinition } from './api'

/** 下拉框只展示尚未加载的扩展指标，保持目录顺序。 */
export function availableMetricOptions(
  metrics: MetricDefinition[],
  selected: string[]
): MetricDefinition[] {
  const chosen = new Set(selected)
  return metrics.filter((metric) => !chosen.has(metric.key))
}

/** 追加一个扩展指标；重复选择不产生重复项，且不修改原数组。 */
export function addMetricSelection(selected: string[], key: string): string[] {
  return selected.includes(key) ? [...selected] : [...selected, key]
}

/** 移除一个扩展指标；不存在时也返回新数组。 */
export function removeMetricSelection(selected: string[], key: string): string[] {
  return selected.filter((item) => item !== key)
}

/** 已选 key 对应的展示名；目录里找不到时回退为 key 本身。 */
export function metricLabel(metrics: MetricDefinition[], key: string): string {
  return metrics.find((metric) => metric.key === key)?.label ?? key
}
