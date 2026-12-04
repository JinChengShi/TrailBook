import { useCallback, useEffect, useState } from 'react'
import type { Project } from '../types'
import { createProject, deleteProject, listProjects, projectRecordCounts, projectTaskCounts, updateProject } from '../db'
import { Button, EmptyState, Loading } from '../components/ui'
import { IconPlus } from '../components/icons'
import { ProjectTasks } from '../components/TaskBoard'
import { useConfirmDelete } from '../lib/useConfirmDelete'

const COLORS = ['#3f6b52', '#4a6b8a', '#8a5b3f', '#7a6a3a', '#6b5b8a', '#8a4a5e', '#3f7a7a', '#8a8578']

export default function Projects() {
  const [projects, setProjects] = useState<Project[]>([])
  const [counts, setCounts] = useState<Record<number, number>>({})
  const [taskCounts, setTaskCounts] = useState<Record<number, number>>({})
  const [loading, setLoading] = useState(true)
  const [name, setName] = useState('')
  const [color, setColor] = useState(COLORS[0])
  const [editingId, setEditingId] = useState<number | null>(null)
  const [editingName, setEditingName] = useState('')
  const { pendingId: confirmId, buttonRef, request: requestDelete, cancel: cancelDelete } = useConfirmDelete<number>()
  const [expandedId, setExpandedId] = useState<number | null>(null)

  const load = useCallback(async () => {
    const [rows, countMap, taskMap] = await Promise.all([
      listProjects(true),
      projectRecordCounts(),
      projectTaskCounts(),
    ])
    setProjects(rows)
    setCounts(countMap)
    setTaskCounts(taskMap)
    setLoading(false)
  }, [])

  useEffect(() => {
    load()
  }, [load])

  async function handleCreate() {
    const value = name.trim()
    if (!value) return
    await createProject(value, color)
    setName('')
    load()
  }

  async function handleRename(id: number) {
    const value = editingName.trim()
    if (value) await updateProject(id, { name: value })
    setEditingId(null)
    load()
  }

  return (
    <div className="fade-in">
      <div className="mb-6">
        <h1 className="display text-display font-semibold tracking-[-0.01em] text-ink">项目</h1>
        <p className="mt-2 text-meta text-ink-3">
          用项目给记录归类，报告里的「分项进展」会按项目分组。
        </p>
      </div>

      <div className="card mb-6 flex flex-wrap items-center gap-3 p-4">
        <input
          className="input h-8 flex-1 text-body"
          placeholder="新项目名称，比如「产品迭代」「客户 A」"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') handleCreate()
          }}
        />
        <div className="flex items-center gap-2">
          {COLORS.map((item) => (
            <button
              key={item}
              className="h-5 w-5 rounded-full transition-transform hover:scale-110"
              style={{
                background: item,
                outline: color === item ? '2px solid #fff' : 'none',
                boxShadow: color === item ? `0 0 0 3px ${item}55` : 'none',
              }}
              onClick={() => setColor(item)}
              aria-label={`选择颜色 ${item}`}
            />
          ))}
        </div>
        <Button variant="primary" size="sm" onClick={handleCreate} disabled={!name.trim()}>
          <IconPlus size={13} />
          添加
        </Button>
      </div>

      {loading ? (
        <Loading />
      ) : projects.length === 0 ? (
        <EmptyState title="还没有项目" hint="添加一个项目，之后记录时就能归类了。" />
      ) : (
        <div className="space-y-2">
          {projects.map((project) => (
            <div key={project.id}>
              <div className="row-card group flex items-center gap-3 px-4 py-3">
              <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: project.color }} />
              {editingId === project.id ? (
                <input
                  autoFocus
                  className="input h-7 flex-1 text-body"
                  value={editingName}
                  onChange={(e) => setEditingName(e.target.value)}
                  onBlur={() => handleRename(project.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleRename(project.id)
                    if (e.key === 'Escape') setEditingId(null)
                  }}
                />
              ) : (
                <div className="min-w-0 flex-1">
                  <span className="text-body font-semibold text-ink">{project.name}</span>
                  {project.archived ? (
                    <span className="ml-2 text-micro text-ink-3">已归档</span>
                  ) : null}
                </div>
              )}
              <span className="shrink-0 text-meta text-ink-3 tabnum">
                {counts[project.id] ?? 0} 条记录 · {taskCounts[project.id] ?? 0} 项任务
              </span>
              <div className="flex shrink-0 items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                <button
                  className="btn btn-quiet btn-sm"
                  onClick={() => setExpandedId(expandedId === project.id ? null : project.id)}
                >
                  {expandedId === project.id ? '收起' : '任务'}
                </button>
                <button
                  className="btn btn-quiet btn-sm"
                  onClick={() => {
                    setEditingId(project.id)
                    setEditingName(project.name)
                  }}
                >
                  重命名
                </button>
                <button
                  className="btn btn-quiet btn-sm"
                  onClick={async () => {
                    await updateProject(project.id, { archived: project.archived ? 0 : 1 })
                    load()
                  }}
                >
                  {project.archived ? '恢复' : '归档'}
                </button>
                <button
                  ref={confirmId === project.id ? buttonRef : undefined}
                  className="btn btn-quiet btn-sm hover:text-danger"
                  onClick={async () => {
                    if (confirmId === project.id) {
                      cancelDelete()
                      await deleteProject(project.id)
                      load()
                    } else {
                      requestDelete(project.id)
                    }
                  }}
                >
                  {confirmId === project.id ? '确认删除' : '删除'}
                </button>
              </div>
            </div>
              {expandedId === project.id && <ProjectTasks projectId={project.id} onChanged={load} />}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
