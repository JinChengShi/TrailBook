import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { Entry, Project, Task, TaskUpdateWithTask } from '../types'
import {
  deleteEntry,
  listEntries,
  listProjects,
  listTaskUpdates,
  listTasks,
  upsertTaskUpdate,
} from '../db'
import { buildPeriod } from '../lib/period'
import { fmtDateCn, fmtMinutes, todayDate, weekdayOf } from '../lib/utils'
import { cn } from '../lib/utils'
import { generateReportFor } from '../lib/generate'
import { EntryEditModal, EntryRow, QuickCapture } from '../components/EntryForms'
import { OpenTasksPanel } from '../components/TaskBoard'
import { Button, EmptyState, Loading } from '../components/ui'
import { IconFile, IconPen } from '../components/icons'

export default function Today() {
  const navigate = useNavigate()
  const [anchor, setAnchor] = useState(todayDate())
  const isToday = anchor === todayDate()
  const period = useMemo(() => buildPeriod('daily', anchor), [anchor])
  const [entries, setEntries] = useState<Entry[]>([])
  const [taskUpdates, setTaskUpdates] = useState<TaskUpdateWithTask[]>([])
  const [projects, setProjects] = useState<Project[]>([])
  const [openTasks, setOpenTasks] = useState<Task[]>([])
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState<Entry | null>(null)
  const [generating, setGenerating] = useState(false)

  const load = useCallback(async () => {
    const [entryRows, projectRows, updateRows, taskRows] = await Promise.all([
      listEntries({ start: period.startAt, end: period.endAt }),
      listProjects(),
      listTaskUpdates(period.start, period.endAt),
      listTasks({ status: 'open', today: period.start }),
    ])
    setEntries(entryRows)
    setProjects(projectRows)
    setTaskUpdates(updateRows)
    setOpenTasks(taskRows)
    setLoading(false)
  }, [period.start, period.startAt, period.endAt])

  useEffect(() => {
    load()
  }, [load])

  // 应用跨天保持打开时，自动切换到新的一天；用户手动翻到别的日期后不再自动跳走
  const lastToday = useRef(todayDate())
  useEffect(() => {
    const timer = setInterval(() => {
      const current = todayDate()
      if (anchor === lastToday.current && current !== lastToday.current) {
        setAnchor(current)
      }
      lastToday.current = current
    }, 60_000)
    return () => clearInterval(timer)
  }, [anchor])

  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects])
  const totalMinutes = entries.reduce((sum, e) => sum + (e.minutes ?? 0), 0)
  const usedProjects = new Set(
    [...entries.map((e) => e.project_id), ...taskUpdates.map((u) => u.project_id)].filter(Boolean),
  ).size
  const totalCount = entries.length + taskUpdates.length

  async function handleGenerate() {
    setGenerating(true)
    try {
      const id = await generateReportFor('daily', period.start)
      navigate(`/reports/${id}`)
    } finally {
      setGenerating(false)
    }
  }

  return (
    <div className="fade-in">
      <div className="mb-6 flex items-start justify-between gap-6">
        <div>
          <div className="eyebrow flex items-center gap-2">
            <span className="h-1.5 w-1.5 bg-accent" />
            {weekdayOf(period.start)} · {isToday ? '今日' : '当日'}
          </div>
          <h1 className="display mt-3 text-display leading-none tracking-[-0.01em] text-ink">
            {fmtDateCn(period.start)}
          </h1>
          <p className="mt-2 text-meta text-ink-3">
            {isToday ? '今天做过的事，都会留在这里。' : '那一天做过的事，都会留在这里。'}
          </p>
        </div>
        <Button variant="primary" onClick={handleGenerate} disabled={generating}>
          <IconFile size={14} />
          {generating ? '生成中…' : isToday ? '生成今日日报' : '生成当日日报'}
        </Button>
      </div>

      <div className="mb-6 grid grid-cols-4 gap-3">
        {[
          { label: '速记', value: entries.length, suffix: '条' },
          {
            label: '工时',
            value: totalMinutes > 0 ? (totalMinutes / 60).toFixed(1).replace(/\.0$/, '') : '0',
            suffix: '小时',
          },
          { label: '项目', value: usedProjects, suffix: '个' },
          { label: '在办任务', value: openTasks.length, suffix: '项' },
        ].map((item) => (
          <div key={item.label} className="card px-4 py-3">
            <div className="text-micro text-ink-3">{item.label}</div>
            <div
              className={cn(
                'mt-2 flex items-baseline gap-1',
                Number(item.value) === 0 && 'opacity-50',
              )}
            >
              <span className="display text-display text-ink tabnum">{item.value}</span>
              <span className="text-micro text-ink-3">{item.suffix}</span>
            </div>
          </div>
        ))}
      </div>

      <QuickCapture
        projects={projects}
        onSaved={load}
        date={anchor}
        onDateChange={(next) => setAnchor(next)}
      />

      <div className="mt-6">
        <OpenTasksPanel
          tasks={openTasks}
          projects={projects}
          date={anchor}
          onGoProjects={() => navigate('/projects')}
          onReload={load}
        />
      </div>

      <div className="mt-6">
        <div className="section-title">
          <h2 className="text-heading font-semibold text-ink">{isToday ? '今日记录' : '当日记录'}</h2>
          <span className="text-tiny tracking-[0.18em] text-ink-3">LOG</span>
          <span className="ml-auto flex items-center gap-3 text-micro text-ink-3 tabnum">
            <span>{totalCount} 条</span>
            <span className="h-3 w-px bg-line" />
            <span>{totalMinutes > 0 ? fmtMinutes(totalMinutes) : '未记工时'}</span>
            <span className="h-3 w-px bg-line" />
            <span>{usedProjects} 个项目</span>
          </span>
        </div>
      </div>

      {loading ? (
        <Loading />
      ) : totalCount === 0 ? (
        <EmptyState
          icon={<IconPen size={22} />}
          title={isToday ? '今天还没有记录' : '这一天还没有记录'}
          hint="在下方在办任务里填一句进展，或随手速记一句。"
        />
      ) : (
        <div className="space-y-2">
          {entries.map((entry) => (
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
          {taskUpdates.map((update) => {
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
                  <p className="mt-1 whitespace-pre-wrap text-body leading-6 text-ink">{update.progress}</p>
                </div>
              </div>
            )
          })}
        </div>
      )}

      <EntryEditModal
        entry={editing}
        projects={projects}
        onClose={() => setEditing(null)}
        onSaved={load}
      />
    </div>
  )
}
