import { buildPeriod } from './period'
import { buildReportMarkdown } from './report'
import {
  createReport,
  findReport,
  getTemplate,
  getTemplateById,
  listEntries,
  listProjects,
  listTaskUpdates,
  listTasks,
} from '../db'
import { parseTemplateOptions } from '../types'
import type { PeriodKind } from '../types'

/**
 * 生成（或返回已存在的）指定周期报告，返回报告 id。
 * 报告生成后即为快照，后续记录变动不会修改历史内容。
 */
export async function generateReportFor(
  kind: PeriodKind,
  anchor?: string,
  templateId?: number,
): Promise<number> {
  const period = buildPeriod(kind, anchor)
  const existing = await findReport(kind, period.start)
  if (existing) return existing.id

  const template = templateId ? await getTemplateById(templateId) : await getTemplate(kind)
  const [entries, projects, taskUpdates, openTasks] = await Promise.all([
    listEntries({ start: period.startAt, end: period.endAt }),
    listProjects(true),
    listTaskUpdates(period.start, period.endAt),
    listTasks({ status: 'open' }),
  ])

  const content = buildReportMarkdown({
    period,
    entries,
    projects,
    template: template?.body,
    taskUpdates,
    openTasks,
    options: parseTemplateOptions(template?.options),
  })

  return createReport({
    kind,
    period_start: period.start,
    period_end: period.end,
    title: period.title,
    content_md: content,
    template_id: template?.id ?? null,
    entry_count: entries.length + taskUpdates.length,
  })
}
