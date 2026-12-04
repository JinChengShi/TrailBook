import { save } from '@tauri-apps/plugin-dialog'
import { invoke } from '@tauri-apps/api/core'
import type { Entry, Project, Report, Task, TaskUpdateWithTask, Template } from '../types'
import { KIND_LABEL } from './report'

export async function saveTextFile(defaultName: string, content: string): Promise<string | null> {
  const ext = defaultName.split('.').pop() ?? 'txt'
  const path = await save({
    defaultPath: defaultName,
    filters: [{ name: ext.toUpperCase(), extensions: [ext] }],
  })
  if (!path) return null
  await invoke<string>('save_text_file', { path, content })
  return path
}

export function buildEntriesMarkdown(
  entries: Entry[],
  projects: Project[],
  taskUpdates: TaskUpdateWithTask[] = [],
): string {
  const projectName = new Map(projects.map((p) => [p.id, p.name]))
  const byDate = new Map<string, { entries: Entry[]; updates: TaskUpdateWithTask[] }>()

  for (const entry of entries) {
    const date = entry.happened_at.slice(0, 10)
    if (!byDate.has(date)) byDate.set(date, { entries: [], updates: [] })
    byDate.get(date)!.entries.push(entry)
  }
  for (const update of taskUpdates) {
    const date = update.entry_date.slice(0, 10)
    if (!byDate.has(date)) byDate.set(date, { entries: [], updates: [] })
    byDate.get(date)!.updates.push(update)
  }

  const dates = Array.from(byDate.keys()).sort().reverse()
  const blocks = dates.map((date) => {
    const day = byDate.get(date)!
    const entryLines = day.entries
      .slice()
      .sort((a, b) => a.happened_at.localeCompare(b.happened_at))
      .map((entry) => {
        const project = entry.project_id ? projectName.get(entry.project_id) ?? '未知项目' : '未归类'
        const minutes = entry.minutes ? ` · ${entry.minutes} 分钟` : ''
        return `- **${entry.happened_at.slice(11)}** 【${KIND_LABEL[entry.kind]}】${entry.content.replace(/\n/g, ' ')}（${project}${minutes}）`
      })
    const updateLines = day.updates.map((update) => {
      const project = update.project_id ? projectName.get(update.project_id) ?? '未知项目' : '未归类'
      const done = update.status === 'done' ? ' · 已结束' : ''
      return `- 【任务】${update.title}：${update.progress.replace(/\n/g, ' ')}（${project}${done}）`
    })
    return `## ${date}\n\n${[...entryLines, ...updateLines].join('\n')}`
  })

  const total = entries.length + taskUpdates.length
  return `# 迹本 · 工作记录导出\n\n> 共 ${total} 条记录，导出于 ${new Date().toLocaleString('zh-CN')}\n\n${blocks.join('\n\n')}\n`
}

export function buildBackupJson(
  entries: Entry[],
  projects: Project[],
  reports: Report[],
  tasks: Task[] = [],
  taskUpdates: TaskUpdateWithTask[] = [],
  templates: Template[] = [],
): string {
  return JSON.stringify(
    {
      app: 'TrailBook',
      version: 2,
      exported_at: new Date().toISOString(),
      projects,
      entries,
      tasks,
      task_updates: taskUpdates,
      templates,
      reports,
    },
    null,
    2,
  )
}

export async function saveWordFile(defaultName: string, bytes: Uint8Array): Promise<string | null> {
  const path = await save({
    defaultPath: defaultName,
    filters: [{ name: 'Word 文档', extensions: ['docx'] }],
  })
  if (!path) return null
  await invoke<string>('save_binary_file', { path, data: Array.from(bytes) })
  return path
}

export async function exportPdf(defaultName: string, html: string): Promise<string | null> {
  const path = await save({
    defaultPath: defaultName,
    filters: [{ name: 'PDF', extensions: ['pdf'] }],
  })
  if (!path) return null
  await invoke<string>('html_to_pdf', { html, outPath: path })
  return path
}
