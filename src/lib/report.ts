import type { Entry, EntryKind, Project, Task, TaskUpdateWithTask, TemplateOptions } from '../types'
import { DEFAULT_TEMPLATE_OPTIONS } from '../types'
import type { Period } from './period'
import { fmtHours, fmtMinutes } from './utils'

export const KIND_LABEL: Record<EntryKind, string> = {
  progress: '进展',
  plan: '计划',
  issue: '问题',
  result: '成果',
  retro: '复盘',
}

export const KIND_ORDER: EntryKind[] = ['result', 'progress', 'issue', 'plan', 'retro']

/** 类型色走 CSS 变量：深色主题下自动提亮，不再是一套 hex 用到底 */
export const KIND_COLOR: Record<EntryKind, string> = {
  result: 'var(--color-result)',
  progress: 'var(--color-progress)',
  issue: 'var(--color-issue)',
  plan: 'var(--color-plan)',
  retro: 'var(--color-retro)',
}

export const DEFAULT_TEMPLATE = `# {{title}}

> {{range}} ｜ 记录 {{count}} 条 ｜ 投入 {{minutes}} ｜ 活跃 {{active_days}} 天

## 一、本期概览

{{summary}}

## 二、关键成果

{{highlights}}

## 三、分项进展

{{by_project}}

## 四、问题与风险

{{issues}}

## 五、下期计划

{{next}}
`

function singleLine(text: string): string {
  return text
    .split('\n')
    .map((l) => l.replace(/^[-*]\s*/, '').trim())
    .filter(Boolean)
    .join('；')
}

function tagSuffix(tags: string | null): string {
  if (!tags) return ''
  const list = tags.split(',').filter(Boolean)
  return list.length ? ` #${list.join(' #')}` : ''
}

function progressLine(progress: string | null): string {
  if (!progress || !progress.trim()) return ''
  return `\n  - 进展：${singleLine(progress)}`
}

function bulletList(entries: Entry[], opts: TemplateOptions): string {
  if (!entries.length) return '_本期无相关记录。_'
  return entries
    .map((e) => {
      const hours = opts.hours && e.minutes && e.minutes > 0 ? `（${fmtHours(e.minutes)} 小时）` : ''
      const tags = opts.tags ? tagSuffix(e.tags) : ''
      const progress = opts.progress ? progressLine(e.progress) : ''
      return `- ${singleLine(e.content)}${hours}${tags}${progress}`
    })
    .join('\n')
}

export interface BuildReportOptions {
  period: Period
  entries: Entry[]
  projects: Project[]
  template?: string | null
  /** 本期内的任务每日进展 */
  taskUpdates?: TaskUpdateWithTask[]
  /** 截至本期结束仍未完成的任务 */
  openTasks?: Task[]
  /** 内容开关 */
  options?: TemplateOptions
}

export function buildReportMarkdown({
  period,
  entries,
  projects,
  template,
  taskUpdates,
  openTasks,
  options,
}: BuildReportOptions): string {
  const opts: TemplateOptions = { ...DEFAULT_TEMPLATE_OPTIONS, ...(options ?? {}) }
  const projectIndex = new Map(projects.map((p) => [p.id, p]))

  // 按项目分组，未归类排最后
  const groups = new Map<
    string,
    {
      name: string
      sort: number
      uncategorized: boolean
      items: Entry[]
      tasks: TaskUpdateWithTask[]
    }
  >()
  const ensureGroup = (projectId: number | null) => {
    const key = projectId == null ? '__none__' : String(projectId)
    if (!groups.has(key)) {
      const project = projectId == null ? null : projectIndex.get(projectId)
      groups.set(key, {
        name: project?.name ?? '未归类',
        sort: project?.sort_order ?? 9999,
        uncategorized: projectId == null,
        items: [],
        tasks: [],
      })
    }
    return groups.get(key)!
  }

  for (const entry of entries) ensureGroup(entry.project_id).items.push(entry)
  for (const update of taskUpdates ?? []) ensureGroup(update.project_id).tasks.push(update)

  const ordered = Array.from(groups.values()).sort((a, b) => a.sort - b.sort)

  const byProject = ordered.length
    ? ordered
        .map((group) => {
          const entryLines = group.items
            .slice()
            .sort((a, b) => a.happened_at.localeCompare(b.happened_at))
            .map((e) => {
              const hours = opts.hours && e.minutes && e.minutes > 0 ? `（${fmtHours(e.minutes)} 小时）` : ''
              const tags = opts.tags ? tagSuffix(e.tags) : ''
              const progress = opts.progress ? progressLine(e.progress) : ''
              return `- 【${KIND_LABEL[e.kind]}】${singleLine(e.content)}${hours}${tags}${progress}`
            })
          const taskLines = opts.tasks
            ? group.tasks
                .slice()
                .sort((a, b) => a.entry_date.localeCompare(b.entry_date))
                .map(
                  (update) =>
                    `- 【任务】${singleLine(update.title)}（${update.entry_date.slice(5).replace('-', '/')}）：${singleLine(update.progress)}`,
                )
            : []
          const lines = [...entryLines, ...taskLines].join('\n')
          return `### ${group.name}\n\n${lines || '_本期无相关记录。_'}`
        })
        .join('\n\n')
    : '_本期无相关记录。_'

  // 「任务 → 状态」紧凑格式：项目按序号编号，每条一行「任务名->状态」
  // 同一任务可能既有条目又有每日进展，按日期取最新的一条，避免重复刷屏
  const compactGroups = ordered
    .map((group) => {
      const items = new Map<string, { title: string; status: string; date: string }>()
      const put = (title: string, status: string, date: string) => {
        const key = title.replace(/\s+/g, '')
        if (!key) return
        const prev = items.get(key)
        // 日期更新时覆盖状态，但保持首次出现的顺序
        if (!prev || prev.date <= date) items.set(key, { title, status, date })
      }

      for (const entry of group.items
        .slice()
        .sort((a, b) => a.happened_at.localeCompare(b.happened_at))) {
        put(
          singleLine(entry.content),
          entry.progress ? singleLine(entry.progress) : '',
          entry.happened_at.slice(0, 10),
        )
      }

      if (opts.tasks) {
        for (const update of group.tasks) {
          put(
            singleLine(update.title),
            singleLine(update.progress) || (update.status === 'done' ? '已完成' : '进行中'),
            update.entry_date,
          )
        }
      }

      const lines = Array.from(items.values()).map((item) =>
        item.status ? `${item.title}->${item.status}` : item.title,
      )

      return { name: group.name, lines, uncategorized: group.uncategorized }
    })
    .filter((group) => group.lines.length)

  // Markdown 单个换行会被并成一段，这里用行尾两个空格做硬换行，保证逐行显示；
  // 任务行用全角空格缩进（普通空格会被 HTML 折叠掉，看不出来）
  // 未归类不单独成组，直接作为顶层条目编号
  const INDENT = '\u3000\u3000'
  const compactLines: string[] = []
  let index = 0
  compactGroups.forEach((group) => {
    if (group.uncategorized) {
      group.lines.forEach((line) => {
        index += 1
        compactLines.push(`${index}、${line}`)
      })
      return
    }
    index += 1
    compactLines.push(`${index}、${group.name}：`)
    compactLines.push(...group.lines.map((line) => `${INDENT}${line}`))
  })

  const byProjectCompact = compactLines.length
    ? compactLines.join('  \n')
    : '_本期无相关记录。_'

  const totalMinutes = entries.reduce((sum, e) => sum + (e.minutes ?? 0), 0)
  const activeDays = new Set(entries.map((e) => e.happened_at.slice(0, 10))).size
  const projectNames = ordered.filter((g) => g.name !== '未归类').map((g) => g.name)

  const topGroup = ordered
    .filter((g) => g.name !== '未归类')
    .slice()
    .sort((a, b) => b.items.length - a.items.length)[0]

  const summaryParts = [
    `本期共记录 ${entries.length} 条工作条目，覆盖 ${projectNames.length} 个项目${
      opts.hours ? `，累计投入 ${fmtMinutes(totalMinutes)}` : ''
    }。`,
  ]
  if (topGroup) {
    summaryParts.push(`其中「${topGroup.name}」投入最多，共 ${topGroup.items.length} 条记录。`)
  }
  if (activeDays > 0) {
    summaryParts.push(`共有 ${activeDays} 天留下记录。`)
  }
  if (opts.next && openTasks && openTasks.length > 0) {
    summaryParts.push(`截至本期结束仍有 ${openTasks.length} 个任务未结束。`)
  }

  const planText =
    opts.next && entries.some((e) => e.kind === 'plan')
      ? bulletList(entries.filter((e) => e.kind === 'plan'), opts)
      : ''
  const openText = opts.next
    ? (openTasks ?? []).map((task) => `- [未结束] ${singleLine(task.title)}`).join('\n')
    : ''
  const nextText = opts.next
    ? [planText, openText].filter(Boolean).join('\n') || '_本期无相关记录。_'
    : ''

  const variables: Record<string, string> = {
    title: period.title,
    range: period.rangeLabel,
    count: String(entries.length),
    minutes: opts.hours ? (totalMinutes > 0 ? fmtMinutes(totalMinutes) : '未记录工时') : '—',
    active_days: String(activeDays),
    summary: summaryParts.join(''),
    highlights: bulletList(entries.filter((e) => e.kind === 'result'), opts),
    by_project: byProject,
    by_project_compact: byProjectCompact,
    issues: bulletList(entries.filter((e) => e.kind === 'issue'), opts),
    next: nextText,
  }

  let body = template && template.trim() ? template : DEFAULT_TEMPLATE
  // 某个占位符被关掉（值为空）时，连同它的二级标题一起移除，避免留下空章节
  for (const [key, value] of Object.entries(variables)) {
    if (!value) {
      body = body.replace(new RegExp(`## [^\\n]*\\n\\n\\{\\{\\s*${key}\\s*\\}\\}\\n*`, 'g'), '')
    }
  }
  return body.replace(/\{\{\s*(\w+)\s*\}\}/g, (match, key: string) => {
    return key in variables ? variables[key] : match
  })
}
