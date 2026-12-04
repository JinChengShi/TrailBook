import { useCallback, useEffect, useMemo, useState } from 'react'
import dayjs from 'dayjs'
import type { Entry, EntryKind, Project, TaskUpdateWithTask } from '../types'
import { deleteEntry, listEntries, listProjects, listTaskUpdates, upsertTaskUpdate } from '../db'
import { presetRange } from '../lib/period'
import { KIND_LABEL } from '../lib/report'
import { fmtDateCn, fmtMinutes, weekdayOf } from '../lib/utils'
import { EntryEditModal, EntryRow } from '../components/EntryForms'
import { EmptyState, Loading, Segmented } from '../components/ui'
import { IconSearch } from '../components/icons'

type Preset = 'today' | 'week' | 'month' | 'quarter' | 'year' | 'all'

const PRESETS: Array<{ value: Preset; label: string }> = [
  { value: 'today', label: '今天' },
  { value: 'week', label: '本周' },
  { value: 'month', label: '本月' },
  { value: 'quarter', label: '本季' },
  { value: 'year', label: '本年' },
  { value: 'all', label: '全部' },
]

const KIND_FILTERS: Array<{ value: EntryKind | ''; label: string }> = [
  { value: '', label: '全部' },
  { value: 'progress', label: KIND_LABEL.progress },
  { value: 'result', label: KIND_LABEL.result },
  { value: 'issue', label: KIND_LABEL.issue },
  { value: 'plan', label: KIND_LABEL.plan },
  { value: 'retro', label: KIND_LABEL.retro },
]

export default function Timeline() {
  const [preset, setPreset] = useState<Preset>('week')
  const [kind, setKind] = useState<EntryKind | ''>('')
  const [projectId, setProjectId] = useState('')
  const [keyword, setKeyword] = useState('')
  const [entries, setEntries] = useState<Entry[]>([])
  const [taskUpdates, setTaskUpdates] = useState<TaskUpdateWithTask[]>([])
  const [projects, setProjects] = useState<Project[]>([])
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState<Entry | null>(null)

  useEffect(() => {
    listProjects(true).then(setProjects)
  }, [])

  const load = useCallback(async () => {
    setLoading(true)
    const range = presetRange(preset)
    const [rows, updates] = await Promise.all([
      listEntries({
        start: range.start,
        end: range.end,
        kind: kind || undefined,
        projectId: projectId ? Number(projectId) : undefined,
        keyword: keyword.trim() || undefined,
      }),
      listTaskUpdates(range.start ?? '0000-01-01', range.end ?? '9999-12-31'),
    ])
    setEntries(rows)
    setTaskUpdates(updates)
    setLoading(false)
  }, [preset, kind, projectId, keyword])

  useEffect(() => {
    const timer = setTimeout(load, keyword ? 220 : 0)
    return () => clearTimeout(timer)
  }, [load, keyword])

  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects])

  // 任务进展按项目、关键词过滤；选了具体条目类型时不再展示任务
  const visibleUpdates = useMemo(() => {
    if (kind) return []
    const kw = keyword.trim().toLowerCase()
    return taskUpdates.filter((update) => {
      if (projectId && String(update.project_id) !== projectId) return false
      if (kw && !`${update.title}${update.progress}`.toLowerCase().includes(kw)) return false
      return true
    })
  }, [taskUpdates, kind, projectId, keyword])

  const grouped = useMemo(() => {
    const map = new Map<string, { entries: Entry[]; updates: TaskUpdateWithTask[] }>()
    const ensure = (date: string) => {
      if (!map.has(date)) map.set(date, { entries: [], updates: [] })
      return map.get(date)!
    }
    for (const entry of entries) ensure(entry.happened_at.slice(0, 10)).entries.push(entry)
    for (const update of visibleUpdates) ensure(update.entry_date.slice(0, 10)).updates.push(update)
    return Array.from(map.entries()).sort((a, b) => b[0].localeCompare(a[0]))
  }, [entries, visibleUpdates])

  const totalMinutes = entries.reduce((sum, e) => sum + (e.minutes ?? 0), 0)
  const totalCount = entries.length + visibleUpdates.length

  return (
    <div className="fade-in">
      <div className="mb-6 flex items-end justify-between">
        <div>
          <h1 className="display text-display font-semibold tracking-[-0.01em] text-ink">时间线</h1>
          <p className="mt-2 text-meta text-ink-3">
            共 {totalCount} 条记录 · {totalMinutes > 0 ? fmtMinutes(totalMinutes) : '未记工时'}
          </p>
        </div>
      </div>

      <div className="card mb-6 flex flex-wrap items-center gap-2 p-4">
        <Segmented value={preset} onChange={setPreset} options={PRESETS} size="sm" />
        <div className="h-5 w-px bg-line" />
        <select className="select h-8 w-[104px] text-meta" value={kind} onChange={(e) => setKind(e.target.value as EntryKind | '')}>
          {KIND_FILTERS.map((item) => (
            <option key={item.value} value={item.value}>
              {item.label}
            </option>
          ))}
        </select>
        <select className="select h-8 w-[132px] text-meta" value={projectId} onChange={(e) => setProjectId(e.target.value)}>
          <option value="">全部项目</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <div className="relative min-w-[160px] flex-1">
          <IconSearch size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-3" />
          <input
            className="input h-8 pl-8 text-meta"
            placeholder="搜索内容…"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
          />
        </div>
      </div>

      {loading ? (
        <Loading />
      ) : grouped.length === 0 ? (
        <EmptyState title="没有匹配的记录" hint="换个时间范围或清空筛选条件试试。" />
      ) : (
        <div className="space-y-6">
          {grouped.map(([date, day]) => {
            const dayMinutes = day.entries.reduce((sum, e) => sum + (e.minutes ?? 0), 0)
            const dayCount = day.entries.length + day.updates.length
            const isToday = date === dayjs().format('YYYY-MM-DD')
            return (
              <section key={date}>
                <div className="mb-2 flex items-center gap-3 px-1">
                  <span className="text-body font-semibold text-ink">{fmtDateCn(date)}</span>
                  <span className="text-micro text-ink-3">{weekdayOf(date)}</span>
                  {isToday && (
                    <span className="chip" style={{ background: 'transparent', color: 'var(--color-accent)', padding: 0 }}>
                      今天
                    </span>
                  )}
                  <span className="ml-auto text-micro text-ink-3">
                    {dayCount} 条{dayMinutes ? ` · ${fmtMinutes(dayMinutes)}` : ''}
                  </span>
                </div>
                <div className="space-y-2">
                  {day.entries.map((entry) => (
                    <EntryRow
                      key={entry.id}
                      entry={entry}
                      project={entry.project_id ? projectMap.get(entry.project_id) : undefined}
                      onEdit={() => setEditing(entry)}
                      onDelete={async () => {
                        await deleteEntry(entry.id)
                        load()
                      }}
                    />
                  ))}
                  {day.updates.map((update) => {
                    const project = update.project_id ? projectMap.get(update.project_id) : undefined
                    return (
                      <div key={`task-${update.id}`} className="row-card group flex gap-3 px-4 py-3">
                        <span
                          className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full"
                          style={{ background: project?.color ?? 'var(--color-ink-3)' }}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2 text-micro text-ink-3">
                            <span className="chip bg-subtle-strong text-ink-3">
                              任务进展
                            </span>
                            <span className="truncate text-ink-2">{update.title}</span>
                            {project && <span>· {project.name}</span>}
                            {update.status === 'done' && <span>· 已结束</span>}
                            <button
                              className="ml-auto shrink-0 text-micro text-ink-3/60 opacity-0 transition-opacity hover:text-danger group-hover:opacity-100 focus:opacity-100"
                              onClick={async () => {
                                await upsertTaskUpdate(update.task_id, update.entry_date, '')
                                load()
                              }}
                            >
                              删除
                            </button>
                          </div>
                          <p className="mt-1 whitespace-pre-wrap text-body leading-6 text-ink">
                            {update.progress}
                          </p>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </section>
            )
          })}
        </div>
      )}

      <EntryEditModal entry={editing} projects={projects} onClose={() => setEditing(null)} onSaved={load} />
    </div>
  )
}
