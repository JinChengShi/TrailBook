import { cn } from '../lib/utils'

export interface ChartDatum {
  label: string
  value: number
  color?: string
  hint?: string
}

/** 柱状趋势图：按天 / 周 / 月展示工时或条数 */
export function TrendBars({
  data,
  unit = '',
  height = 150,
}: {
  data: ChartDatum[]
  unit?: string
  height?: number
}) {
  const max = Math.max(1, ...data.map((d) => d.value))
  const showEvery = data.length > 12 ? Math.ceil(data.length / 6) : 1

  if (!data.length) {
    return <div className="py-10 text-center text-meta text-ink-3">暂无数据</div>
  }

  return (
    <div>
      <div className="flex items-end gap-1" style={{ height }}>
        {data.map((item, index) => (
          <div
            key={`${item.label}-${index}`}
            className="group relative flex h-full flex-1 flex-col justify-end"
            title={`${item.label}：${item.value}${unit}`}
          >
            <div
              className="w-full rounded-t-[3px] bg-ink-3/50 transition-colors group-hover:bg-accent/70"
              style={{ height: `${Math.max(item.value > 0 ? 3 : 0, (item.value / max) * 100)}%` }}
            />
          </div>
        ))}
      </div>
      <div className="mt-2 flex justify-between text-tiny text-ink-3">
        {data
          .map((item, index) => ({ item, index }))
          .filter(({ index }) => index % showEvery === 0 || index === data.length - 1)
          .map(({ item, index }) => (
            <span key={`${item.label}-label-${index}`} className="whitespace-nowrap">
              {item.label}
            </span>
          ))}
      </div>
    </div>
  )
}

/** 横向占比条 */
export function ShareBars({
  data,
  unit = '',
}: {
  data: Array<{ label: string; value: number; color: string }>
  unit?: string
}) {
  const total = data.reduce((sum, item) => sum + item.value, 0)
  if (!data.length || total === 0) {
    return <div className="py-10 text-center text-meta text-ink-3">暂无数据</div>
  }
  const max = Math.max(...data.map((item) => item.value))

  return (
    <div className="space-y-3">
      {data.map((item) => (
        <div key={item.label}>
          <div className="mb-1 flex items-baseline justify-between text-meta">
            <span className="flex items-center gap-2 text-ink-2">
              <span className="h-2 w-2 rounded-full" style={{ background: item.color }} />
              {item.label}
            </span>
            <span className="font-mono text-micro text-ink-3">
              {item.value}
              {unit} · {Math.round((item.value / total) * 100)}%
            </span>
          </div>
          <div className="h-[6px] overflow-hidden rounded-full bg-subtle-strong">
            <div
              className="h-full rounded-full transition-all"
              style={{ width: `${(item.value / max) * 100}%`, background: item.color }}
            />
          </div>
        </div>
      ))}
    </div>
  )
}

/** 环形占比图 */
export function Donut({
  data,
  centerLabel,
  size = 132,
}: {
  data: Array<{ label: string; value: number; color: string }>
  centerLabel: string
  size?: number
}) {
  const total = data.reduce((sum, item) => sum + item.value, 0)
  const radius = 52
  const circumference = 2 * Math.PI * radius

  if (total === 0) {
    return <div className="py-10 text-center text-meta text-ink-3">暂无数据</div>
  }

  let offset = 0

  return (
    <svg width={size} height={size} viewBox="0 0 140 140" role="img">
      <circle cx="70" cy="70" r={radius} fill="none" stroke="var(--color-subtle-strong)" strokeWidth="16" />
      {data.map((item) => {
        const length = (item.value / total) * circumference
        const dash = `${length} ${circumference - length}`
        const element = (
          <circle
            key={item.label}
            cx="70"
            cy="70"
            r={radius}
            fill="none"
            stroke={item.color}
            strokeWidth="16"
            strokeDasharray={dash}
            strokeDashoffset={-offset}
            transform="rotate(-90 70 70)"
          />
        )
        offset += length
        return element
      })}
      <text x="70" y="68" textAnchor="middle" fontSize="var(--text-heading)" fontWeight="600" fill="var(--color-ink)">
        {centerLabel}
      </text>
      <text x="70" y="84" textAnchor="middle" fontSize="var(--text-tiny)" fill="var(--color-ink-3)">
        条记录
      </text>
    </svg>
  )
}

export function Legend({ items }: { items: Array<{ label: string; color: string; value: string }> }) {
  return (
    <ul className="space-y-2">
      {items.map((item) => (
        <li key={item.label} className={cn('flex items-center gap-2 text-meta text-ink-2')}>
          <span className="h-2 w-2 rounded-full" style={{ background: item.color }} />
          <span className="flex-1">{item.label}</span>
          <span className="font-mono text-micro text-ink-3">{item.value}</span>
        </li>
      ))}
    </ul>
  )
}
