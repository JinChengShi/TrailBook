export type EntryKind = 'progress' | 'plan' | 'issue' | 'result' | 'retro'

export type PeriodKind = 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'yearly'

export type ReportStatus = 'draft' | 'final'

export interface Project {
  id: number
  name: string
  color: string
  sort_order: number
  archived: number
  created_at: string
}

export interface Entry {
  id: number
  happened_at: string
  kind: EntryKind
  content: string
  /** 今日进展 / 完成情况，可为空 */
  progress: string | null
  project_id: number | null
  minutes: number | null
  status: string
  created_at: string
  updated_at: string
  /** 由 entry_tag 聚合出的逗号分隔标签 */
  tags: string | null
}

export interface Report {
  id: number
  kind: PeriodKind
  period_start: string
  period_end: string
  title: string
  content_md: string
  status: ReportStatus
  template_id: number | null
  entry_count: number
  created_at: string
  updated_at: string
}

export interface Template {
  id: number
  kind: PeriodKind
  name: string
  body: string
  /** JSON 字符串，见 TemplateOptions */
  options: string
  is_default: number
}

/** 报告内容开关 */
export interface TemplateOptions {
  /** 条目后是否显示工时 */
  hours: boolean
  /** 是否显示每条记录的进展文字 */
  progress: boolean
  /** 是否显示标签 */
  tags: boolean
  /** 是否包含任务每日进展 */
  tasks: boolean
  /** 是否包含下期计划与未结束任务 */
  next: boolean
}

export const DEFAULT_TEMPLATE_OPTIONS: TemplateOptions = {
  hours: true,
  progress: true,
  tags: true,
  tasks: true,
  next: true,
}

export function parseTemplateOptions(raw: string | null | undefined): TemplateOptions {
  if (!raw) return { ...DEFAULT_TEMPLATE_OPTIONS }
  try {
    const parsed = JSON.parse(raw) as Partial<TemplateOptions>
    return { ...DEFAULT_TEMPLATE_OPTIONS, ...parsed }
  } catch {
    return { ...DEFAULT_TEMPLATE_OPTIONS }
  }
}

export interface EntryDraft {
  happened_at: string
  kind: EntryKind
  content: string
  progress: string | null
  project_id: number | null
  minutes: number | null
  tags: string[]
}

export type TaskStatus = 'open' | 'done'

export interface Task {
  id: number
  project_id: number | null
  title: string
  status: TaskStatus
  created_at: string
  completed_at: string | null
  /** 最近一条进展内容（查询时带出） */
  last_progress: string | null
  /** 最近一条进展的日期 */
  last_update_date: string | null
  /** 今日已有进展（查询时带出） */
  today_progress: string | null
}

export interface TaskUpdate {
  id: number
  task_id: number
  entry_date: string
  progress: string
  created_at: string
  updated_at: string
}

export interface TaskUpdateWithTask extends TaskUpdate {
  title: string
  project_id: number | null
  status: TaskStatus
}
