import { useCallback, useEffect, useMemo, useState } from 'react'
import dayjs from 'dayjs'
import type { Entry, EntryKind, Project, TaskUpdateWithTask } from '../types'
import { listEntries, listProjects, listTaskUpdates } from '../db'
import { buildPeriod } from '../lib/period'
import { KIND_COLOR, KIND_LABEL } from '../lib/report'
import { fmtHours, fmtMinutes } from '../lib/utils'
import { Donut, Legend, ShareBars, TrendBars } from '../components/charts'
import { EmptyState, Segmented, Skeleton } from '../components/ui'
import { IconChart } from '../components/icons'

type StatsRange = '7d' | '30d' | 'quarter' | 'year'

const RANGES: Array<{ value: StatsRange; label: string }> = [
  { value: '7d', label: '近 7 天' },
  { value: '30d', label: '近 30 天' },
  { value: 'quarter', label: '本季度' },
  { value: 'year', label: '本年度' },
]

const TASK_UPDATE_META = { label: '任务进展', color: 'var(--color-moss)' }

interface Bucket {
  key: string
  label: string
}

function buildBuckets(range: StatsRange): { buckets: Bucket[]; bucketOf: (stamp: string) => string; unit: string } {
  if (range === '7d' || range === '30d') {
    const days = range === '7d' ? 7 : 30
    const buckets: Bucket[] = []
    for (let i = days - 1; i >= 0; i -= 1) {
      const day = dayjs().subtract(i, 'day')
      buckets.push({ key: day.format('YYYY-MM-DD'), label: day.format('M/D') })
    }
    return { buckets, bucketOf: (stamp) => stamp.slice(0, 10), unit: '天' }
  }

  if (range === 'quarter') {
    const { start, end } = buildPeriod('quarterly')
    const buckets: Bucket[] = []
    let cursor = dayjs(start).startOf('isoWeek')
    const last = dayjs(end)
    while (cursor.isBefore(last) || cursor.isSame(last, 'day')) {
      buckets.push({ key: cursor.format('YYYY-MM-DD'), label: cursor.format('M/D') })
      cursor = cursor.add(1, 'week')
    }
    return {
      buckets,
      bucketOf: (stamp) => dayjs(stamp).startOf('isoWeek').format('YYYY-MM-DD'),
      unit: '周',
    }
  }

  const buckets: Bucket[] = []
  for (let i = 0; i < 12; i += 1) {
    const month = dayjs().startOf('year').add(i, 'month')
    buckets.push({ key: month.format('YYYY-MM'), label: `${month.month() + 1}月` })
  }
  return { buckets, bucketOf: (stamp) => stamp.slice(0, 7), unit: '月' }
}

export default function Stats() {
  const [range, setRange] = useState<StatsRange>('30d')
  const [entries, setEntries] = useState<Entry[]>([])
  const [taskUpdates, setTaskUpdates] = useState<TaskUpdateWithTask[]>([])
  const [projects, setProjects] = useState<Project[]>([])
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    setLoading(true)
    let start: string
    let end: string

    if (range === '7d') {
      start = dayjs().subtract(6, 'day').format('YYYY-MM-DD 00:00')
      end = dayjs().add(1, 'day').format('YYYY-MM-DD')
    } else if (range === '30d') {
      start = dayjs().subtract(29, 'day').format('YYYY-MM-DD 00:00')
      end = dayjs().add(1, 'day').format('YYYY-MM-DD')
    } else {
      const period = buildPeriod(range === 'quarter' ? 'quarterly' : 'yearly')
      start = period.startAt
      end = period.endAt
    }

    const [rows, projectRows, updateRows] = await Promise.all([
      listEntries({ start, end }),
      listProjects(true),
      listTaskUpdates(start, end),
    ])
    setEntries(rows)
    setProjects(projectRows)
    setTaskUpdates(updateRows)
    setLoading(false)
  }, [range])

  useEffect(() => {
    load()
  }, [load])

  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects])

  const stats = useMemo(() => {
    const totalMinutes = entries.reduce((sum, entry) => sum + (entry.minutes ?? 0), 0)
    const records: Array<{ at: string; projectId: number | null; kind: EntryKind | 'task_update'; minutes: number }> = [
      ...entries.map((entry) => ({
        at: entry.happened_at,
        projectId: entry.project_id,
        kind: entry.kind,
        minutes: entry.minutes ?? 0,
      })),
      ...taskUpdates.map((update) => ({
        at: `${update.entry_date} 00:00`,
        projectId: update.project_id,
        kind: 'task_update' as const,
        minutes: 0,
      })),
    ]
    const activeDays = new Set(records.map((record) => record.at.slice(0, 10))).size
    const projectIds = new Set(records.map((record) => record.projectId).filter((id): id is number => id != null))

    const hasMinutes = totalMinutes > 0
    const metric = (record: { minutes: number }) => (hasMinutes ? record.minutes : 1)
    const unit = hasMinutes ? 'h' : '条'

    const { buckets, bucketOf, unit: bucketUnit } = buildBuckets(range)
    const trendMap = new Map<string, number>()
    for (const record of records) {
      const key = bucketOf(record.at)
      const value = hasMinutes ? record.minutes / 60 : 1
      trendMap.set(key, (trendMap.get(key) ?? 0) + value)
    }
    const trend = buckets.map((bucket) => ({
      label: bucket.label,
      value: Math.round((trendMap.get(bucket.key) ?? 0) * 10) / 10,
      hint: `${bucket.label}`,
    }))

    const projectTotals = new Map<string, { name: string; color: string; value: number }>()
    for (const record of records) {
      const project = record.projectId ? projectMap.get(record.projectId) : null
      const key = project ? String(project.id) : 'none'
      const name = project?.name ?? '未归类'
      const color = project?.color ?? 'var(--color-moss)'
      if (!projectTotals.has(key)) projectTotals.set(key, { name, color, value: 0 })
      projectTotals.get(key)!.value += metric(record)
    }
    const projectSeries = Array.from(projectTotals.values())
      .sort((a, b) => b.value - a.value)
      .map((item) => ({
        label: item.name,
        value: hasMinutes ? Math.round((item.value / 60) * 10) / 10 : item.value,
        color: item.color,
      }))

    const kindTotals = new Map<string, number>()
    for (const record of records) {
      kindTotals.set(record.kind, (kindTotals.get(record.kind) ?? 0) + 1)
    }
    const kindSeries = Array.from(kindTotals.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([kind, value]) =>
        kind === 'task_update'
          ? { label: TASK_UPDATE_META.label, value, color: TASK_UPDATE_META.color }
          : { label: KIND_LABEL[kind as EntryKind], value, color: KIND_COLOR[kind as EntryKind] },
      )

    return {
      recordCount: records.length,
      totalMinutes,
      activeDays,
      projectCount: projectIds.size,
      hasMinutes,
      unit,
      bucketUnit,
      trend,
      projectSeries,
      kindSeries,
    }
  }, [entries, taskUpdates, projectMap, range])

  return (
    <div className="fade-in">
      <div className="mb-6 flex items-end justify-between">
        <div>
          <h1 className="display text-display font-semibold tracking-[-0.01em] text-ink">统计</h1>
          <p className="mt-2 text-meta text-ink-3">统计工时与项目投入分布，帮你看清时间去向</p>
        </div>
        <Segmented value={range} onChange={setRange} options={RANGES} size="sm" />
      </div>

      {loading ? (
        <div className="space-y-4">
          <div className="grid grid-cols-4 gap-3">
            {[0, 1, 2, 3].map((index) => (
              <div key={index} className="card px-4 py-3">
                <Skeleton className="h-3 w-16" />
                <Skeleton className="mt-2 h-6 w-12" />
              </div>
            ))}
          </div>
          <div className="card p-4">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="mt-4 h-[150px] w-full" />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="card p-4">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="mt-4 h-32 w-full" />
            </div>
            <div className="card p-4">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="mt-4 h-32 w-full" />
            </div>
          </div>
        </div>
      ) : stats.recordCount === 0 ? (
        <EmptyState
          icon={<IconChart size={22} />}
          title="这个区间还没有记录"
          hint="先记几条工作条目，统计会自动长出来。"
        />
      ) : (
        <>
          <div className="mb-4 grid grid-cols-4 gap-3">
            {[
              { label: '记录条数', value: String(stats.recordCount), suffix: '条' },
              { label: '累计工时', value: fmtHours(stats.totalMinutes), suffix: '小时' },
              { label: '活跃天数', value: String(stats.activeDays), suffix: '天' },
              { label: '覆盖项目', value: String(stats.projectCount), suffix: '个' },
            ].map((item) => (
              <div key={item.label} className="card px-4 py-3">
                <div className="text-micro text-ink-3">{item.label}</div>
                <div className="mt-2 flex items-baseline gap-1">
                  <span className="display text-display font-semibold tracking-[-0.01em] text-ink">{item.value}</span>
                  <span className="text-micro text-ink-3">{item.suffix}</span>
                </div>
              </div>
            ))}
          </div>

          <section className="card mb-4 p-4">
            <div className="mb-4 flex items-baseline justify-between">
              <h2 className="text-heading font-semibold text-ink">{stats.hasMinutes ? '工时趋势' : '记录趋势'}</h2>
              <span className="text-micro text-ink-3">按{stats.bucketUnit} · 单位 {stats.unit}</span>
            </div>
            <TrendBars data={stats.trend} unit={stats.unit} />
          </section>

          <div className="grid grid-cols-2 gap-4">
            <section className="card p-4">
              <h2 className="mb-4 text-heading font-semibold text-ink">项目投入</h2>
              <ShareBars data={stats.projectSeries} unit={stats.unit} />
            </section>
            <section className="card p-4">
              <h2 className="mb-4 text-heading font-semibold text-ink">记录类型分布</h2>
              <div className="flex items-center gap-6">
                <Donut data={stats.kindSeries} centerLabel={String(stats.recordCount)} />
                <div className="min-w-0 flex-1">
                  <Legend
                    items={stats.kindSeries.map((item) => ({
                      label: item.label,
                      color: item.color,
                      value: `${item.value} 条`,
                    }))}
                  />
                </div>
              </div>
            </section>
          </div>

          <p className="mt-4 text-micro text-ink-3">
            合计投入 {fmtMinutes(stats.totalMinutes)}，{stats.hasMinutes ? '统计按工时分布' : '未记录工时，统计按条目数分布'}。
          </p>
        </>
      )}
    </div>
  )
}
