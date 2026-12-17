import { useCallback, useEffect, useState } from 'react'
import type { Entry, Project, Task } from '../types'
import { createTask, deleteTask, finishTask, listEntries, listTasks, setTaskStatus, upsertTaskUpdate } from '../db'
import { todayDate } from '../lib/utils'

import { KIND_COLOR, KIND_LABEL } from '../lib/report'
import { Button, EmptyState } from './ui'
import { IconPlus } from './icons'
import { useConfirmDelete } from '../lib/useConfirmDelete'

function TaskUpdateRow({
  task,
  project,
  date,
  isToday,
  onSaved,
}: {
  task: Task
  project?: Project
  date: string
  isToday: boolean
  onSaved: () => void
}) {
  const [value, setValue] = useState(task.today_progress ?? '')
  const [saving, setSaving] = useState(false)
  const dirty = value.trim() !== (task.today_progress ?? '').trim()

  useEffect(() => {
    setValue(task.today_progress ?? '')
  }, [task.today_progress])

  async function save() {
    setSaving(true)
    try {
      await upsertTaskUpdate(task.id, date, value)
      onSaved()
    } finally {
      setSaving(false)
    }
  }

  async function finish() {
    await finishTask(task)
    onSaved()
  }

  return (
    <div className="row-card group px-4 py-3">
      <div className="flex items-center gap-2">
        <span
          className="h-2 w-2 shrink-0 rounded-full"
          style={{ background: project?.color ?? 'var(--color-ink-3)' }}
        />
        <span className="text-body font-medium text-ink">{task.title}</span>
        {project && <span className="text-micro text-ink-3">{project.name}</span>}
        {task.today_progress ? (
          <span className="chip" style={{ background: 'transparent', color: 'var(--color-result)', padding: 0 }}>
            {isToday ? '今日已更新' : '当日已更新'}
          </span>
        ) : null}
        <button
          className="btn btn-quiet btn-sm ml-auto opacity-0 transition-opacity group-hover:opacity-100 focus:opacity-100"
          onClick={finish}
        >
          标记结束
        </button>
      </div>
      <div className="mt-3 flex gap-2">
        <input
          className="input h-9 flex-1 border-line/80 bg-subtle text-body"
          placeholder={isToday ? '今天推进到哪了？' : '这一天推进到哪了？'}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && dirty) save()
          }}
        />
        <Button size="sm" variant="primary" onClick={save} disabled={!dirty || saving}>
          {saving ? '保存中' : '保存'}
        </Button>
      </div>
      {task.last_progress && task.last_update_date !== date ? (
        <p className="mt-2 pl-4 text-micro text-ink-3">
          上次进展（{task.last_update_date?.slice(5)}）：{task.last_progress}
        </p>
      ) : null}
    </div>
  )
}

export function OpenTasksPanel({
  tasks,
  projects,
  date,
  onGoProjects,
  onReload,
}: {
  tasks: Task[]
  projects: Project[]
  /** 页面当前查看的日期，任务进展归属到这一天 */
  date: string
  onGoProjects: () => void
  onReload: () => void
}) {
  const isToday = date === todayDate()

  const projectMap = new Map(projects.map((p) => [p.id, p]))
  const updated = tasks.filter((task) => task.today_progress).length

  return (
    <div>
      <div className="section-title">
        <h2 className="text-heading font-semibold text-ink">在办任务</h2>
        <span className="text-tiny tracking-[0.18em] text-ink-3">OPEN</span>
        {tasks.length > 0 && (
          <span className="ml-auto text-micro text-ink-3 tabnum">
            {isToday ? '今日' : '当日'}已更新 {updated} / {tasks.length}
          </span>
        )}
      </div>

      {tasks.length === 0 ? (
        <EmptyState
          compact
          title="没有进行中的任务"
          hint="任务在项目里新建，之后每天在这里更新进展。"
          action={
            <Button variant="ghost" size="sm" onClick={onGoProjects}>
              <IconPlus size={12} />
              新建任务
            </Button>
          }
        />
      ) : (
        <div className="space-y-2">
          {tasks.map((task) => (
            <TaskUpdateRow
              key={task.id}
              task={task}
              project={task.project_id ? projectMap.get(task.project_id) : undefined}
              date={date}
              isToday={isToday}
              onSaved={onReload}
            />
          ))}
        </div>
      )}
    </div>
  )
}

export function ProjectTasks({ projectId, onChanged }: { projectId: number; onChanged?: () => void }) {
  const [tasks, setTasks] = useState<Task[]>([])
  const [records, setRecords] = useState<Entry[]>([])
  const [title, setTitle] = useState('')
  const { pendingId: confirmId, buttonRef, request: requestDelete, cancel: cancelDelete } = useConfirmDelete<number>()

  const load = useCallback(async () => {
    const [taskRows, entryRows] = await Promise.all([
      listTasks({ status: 'all', projectId }),
      listEntries({ projectId }),
    ])
    setTasks(taskRows)
    setRecords(entryRows)
  }, [projectId])

  useEffect(() => {
    load()
  }, [load])

  async function add() {
    const value = title.trim()
    if (!value) return
    await createTask(value, projectId)
    setTitle('')
    await load()
    onChanged?.()
  }

  return (
    <div className="mt-2 rounded-[10px] border border-line bg-subtle px-4 py-3">
      <div className="flex gap-2">
        <input
          className="input h-8 flex-1 text-meta"
          placeholder="新建任务，回车保存"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') add()
          }}
        />
        <Button size="sm" onClick={add} disabled={!title.trim()}>
          添加
        </Button>
      </div>

      {tasks.length === 0 ? (
        <p className="mt-3 px-1 text-meta text-ink-3">这个项目还没有任务。</p>
      ) : (
        <div className="mt-3 space-y-2">
          {tasks.map((task) => (
            <div
              key={task.id}
              className="row-card flex items-center gap-3 px-3 py-2"
            >
              <span
                className="h-1.5 w-1.5 shrink-0 rounded-full"
                style={{ background: task.status === 'done' ? 'var(--color-line-strong)' : 'var(--color-moss)' }}
              />
              <span
                className={
                  task.status === 'done'
                    ? 'text-body text-ink-3 line-through'
                    : 'text-body text-ink'
                }
              >
                {task.title}
              </span>
              {task.last_progress && (
                <span className="min-w-0 flex-1 truncate text-right text-micro text-ink-3">
                  {task.last_update_date?.slice(5)} · {task.last_progress}
                </span>
              )}
              <div className="ml-auto flex shrink-0 items-center gap-1">
                <button
                  className="btn btn-quiet btn-sm"
                  onClick={async () => {
                    if (task.status === 'open') {
                      await finishTask(task)
                    } else {
                      await setTaskStatus(task.id, 'open')
                    }
                    await load()
                    onChanged?.()
                  }}
                >
                  {task.status === 'open' ? '结束' : '重新打开'}
                </button>
                <button
                  ref={confirmId === task.id ? buttonRef : undefined}
                  className="btn btn-quiet btn-sm hover:text-danger"
                  onClick={async () => {
                    if (confirmId === task.id) {
                      cancelDelete()
                      await deleteTask(task.id)
                      await load()
                      onChanged?.()
                    } else {
                      requestDelete(task.id)
                    }
                  }}
                >
                  {confirmId === task.id ? '确认删除' : '删除'}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="mt-3 border-t border-line/70 pt-3">
        <div className="flex items-center justify-between px-1 text-micro text-ink-3">
          <span>记录</span>
          <span className="tabnum">{records.length} 条</span>
        </div>
        {records.length === 0 ? (
          <p className="mt-2 px-1 text-meta text-ink-3">这个项目还没有记录。</p>
        ) : (
          <div className="mt-2 space-y-1">
            {records.slice(0, 20).map((entry) => (
              <div key={entry.id} className="flex items-start gap-2 px-1 py-1">
                <span className="w-9 shrink-0 pt-1 font-mono text-micro text-ink-3">
                  {entry.happened_at.slice(5, 10)}
                </span>
                <span className="chip shrink-0" style={{ background: 'transparent', color: KIND_COLOR[entry.kind], padding: 0 }}>
                  {KIND_LABEL[entry.kind]}
                </span>
                <p className="min-w-0 flex-1 truncate text-meta text-ink-2">{entry.content}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
