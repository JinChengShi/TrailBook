import Database from '@tauri-apps/plugin-sql'
import type {
  Entry,
  EntryDraft,
  EntryKind,
  PeriodKind,
  Project,
  Report,
  ReportStatus,
  Task,
  TaskStatus,
  TaskUpdateWithTask,
  Template,
} from '../types'
import { nowStamp, todayDate } from '../lib/utils'

let dbPromise: Promise<Database> | null = null

export function getDb(): Promise<Database> {
  if (!dbPromise) {
    dbPromise = Database.load('sqlite:trailbook.db').catch((err) => {
      dbPromise = null
      throw err
    })
  }
  return dbPromise
}

const ENTRY_SELECT = `
  SELECT e.*, (
    SELECT group_concat(t.name, ',')
    FROM entry_tag et JOIN tag t ON t.id = et.tag_id
    WHERE et.entry_id = e.id
  ) AS tags
  FROM entry e
`

export interface EntryFilter {
  start?: string
  end?: string
  projectId?: number | null
  kind?: EntryKind | ''
  keyword?: string
}

export async function listEntries(filter: EntryFilter = {}): Promise<Entry[]> {
  const db = await getDb()
  const where: string[] = []
  const args: unknown[] = []

  if (filter.start) {
    where.push('e.happened_at >= ?')
    args.push(filter.start)
  }
  if (filter.end) {
    where.push('e.happened_at < ?')
    args.push(filter.end)
  }
  if (filter.projectId != null) {
    where.push('e.project_id = ?')
    args.push(filter.projectId)
  }
  if (filter.kind) {
    where.push('e.kind = ?')
    args.push(filter.kind)
  }
  if (filter.keyword) {
    const keyword = filter.keyword.trim().replace(/^#/, '')
    where.push(
      `(e.content LIKE ? OR e.id IN (
        SELECT et.entry_id FROM entry_tag et JOIN tag t ON t.id = et.tag_id WHERE t.name LIKE ?
      ))`,
    )
    args.push(`%${keyword}%`, `%${keyword}%`)
  }

  const sql = `${ENTRY_SELECT} ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY e.happened_at DESC, e.id DESC`
  return db.select<Entry[]>(sql, args)
}

async function setEntryTags(entryId: number, tags: string[]): Promise<void> {
  const db = await getDb()
  await db.execute('DELETE FROM entry_tag WHERE entry_id = ?', [entryId])
  for (const name of tags) {
    await db.execute('INSERT OR IGNORE INTO tag (name) VALUES (?)', [name])
    const rows = await db.select<{ id: number }[]>('SELECT id FROM tag WHERE name = ?', [name])
    const tagId = rows[0]?.id
    if (tagId) {
      await db.execute('INSERT OR IGNORE INTO entry_tag (entry_id, tag_id) VALUES (?, ?)', [entryId, tagId])
    }
  }
}

export async function createEntry(draft: EntryDraft): Promise<number> {
  const db = await getDb()
  const stamp = nowStamp()
  const result = await db.execute(
    `INSERT INTO entry (happened_at, kind, content, progress, project_id, minutes, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 'open', ?, ?)`,
    [draft.happened_at, draft.kind, draft.content, draft.progress, draft.project_id, draft.minutes, stamp, stamp],
  )
  const id = Number(result.lastInsertId)
  await setEntryTags(id, draft.tags)
  return id
}

export async function updateEntry(id: number, draft: EntryDraft): Promise<void> {
  const db = await getDb()
  await db.execute(
    `UPDATE entry SET happened_at = ?, kind = ?, content = ?, progress = ?, project_id = ?, minutes = ?, updated_at = ?
     WHERE id = ?`,
    [draft.happened_at, draft.kind, draft.content, draft.progress, draft.project_id, draft.minutes, nowStamp(), id],
  )
  await setEntryTags(id, draft.tags)
}

export async function deleteEntry(id: number): Promise<void> {
  const db = await getDb()
  await db.execute('DELETE FROM entry_tag WHERE entry_id = ?', [id])
  await db.execute('DELETE FROM entry WHERE id = ?', [id])
}

/** 全部历史标签，按使用次数降序，用于输入联想 */
export async function listAllTags(): Promise<string[]> {
  const db = await getDb()
  const rows = await db.select<Array<{ name: string }>>(
    `SELECT t.name AS name
     FROM tag t LEFT JOIN entry_tag et ON et.tag_id = t.id
     GROUP BY t.id
     ORDER BY COUNT(et.entry_id) DESC, t.name ASC`,
  )
  return rows.map((row) => row.name)
}

export async function listProjects(includeArchived = false): Promise<Project[]> {
  const db = await getDb()
  const sql = `SELECT * FROM project ${includeArchived ? '' : 'WHERE archived = 0'} ORDER BY sort_order ASC, id ASC`
  return db.select<Project[]>(sql)
}

export async function createProject(name: string, color: string): Promise<number> {
  const db = await getDb()
  const result = await db.execute('INSERT INTO project (name, color, sort_order) VALUES (?, ?, ?)', [
    name,
    color,
    Date.now() % 100000,
  ])
  return Number(result.lastInsertId)
}

export async function updateProject(id: number, patch: Partial<Pick<Project, 'name' | 'color' | 'archived'>>): Promise<void> {
  const db = await getDb()
  const fields: string[] = []
  const args: unknown[] = []
  for (const [key, value] of Object.entries(patch)) {
    fields.push(`${key} = ?`)
    args.push(value)
  }
  if (!fields.length) return
  args.push(id)
  await db.execute(`UPDATE project SET ${fields.join(', ')} WHERE id = ?`, args)
}

export async function deleteProject(id: number): Promise<void> {
  const db = await getDb()
  await db.execute('UPDATE entry SET project_id = NULL WHERE project_id = ?', [id])
  await db.execute(
    'DELETE FROM task_update WHERE task_id IN (SELECT id FROM task WHERE project_id = ?)',
    [id],
  )
  await db.execute('DELETE FROM task WHERE project_id = ?', [id])
  await db.execute('DELETE FROM project WHERE id = ?', [id])
}

export async function projectRecordCounts(): Promise<Record<number, number>> {
  const db = await getDb()
  const entryRows = await db.select<Array<{ project_id: number; count: number }>>(
    'SELECT project_id, COUNT(*) AS count FROM entry WHERE project_id IS NOT NULL GROUP BY project_id',
  )
  const updateRows = await db.select<Array<{ project_id: number; count: number }>>(
    'SELECT t.project_id AS project_id, COUNT(*) AS count FROM task_update u JOIN task t ON t.id = u.task_id WHERE t.project_id IS NOT NULL GROUP BY t.project_id',
  )
  const map: Record<number, number> = {}
  for (const row of entryRows) map[row.project_id] = (map[row.project_id] ?? 0) + row.count
  for (const row of updateRows) map[row.project_id] = (map[row.project_id] ?? 0) + row.count
  return map
}

export async function projectTaskCounts(): Promise<Record<number, number>> {
  const db = await getDb()
  const rows = await db.select<Array<{ project_id: number; count: number }>>(
    'SELECT project_id, COUNT(*) AS count FROM task WHERE project_id IS NOT NULL GROUP BY project_id',
  )
  const map: Record<number, number> = {}
  for (const row of rows) map[row.project_id] = row.count
  return map
}

export async function listReports(): Promise<Report[]> {
  const db = await getDb()
  return db.select<Report[]>('SELECT * FROM report ORDER BY period_start DESC, id DESC')
}

export async function getReport(id: number): Promise<Report | null> {
  const db = await getDb()
  const rows = await db.select<Report[]>('SELECT * FROM report WHERE id = ?', [id])
  return rows[0] ?? null
}

export async function findReport(kind: PeriodKind, start: string): Promise<Report | null> {
  const db = await getDb()
  const rows = await db.select<Report[]>(
    'SELECT * FROM report WHERE kind = ? AND period_start = ? ORDER BY id DESC LIMIT 1',
    [kind, start],
  )
  return rows[0] ?? null
}

export async function createReport(input: {
  kind: PeriodKind
  period_start: string
  period_end: string
  title: string
  content_md: string
  template_id: number | null
  entry_count: number
}): Promise<number> {
  const db = await getDb()
  const stamp = nowStamp()
  const result = await db.execute(
    `INSERT INTO report (kind, period_start, period_end, title, content_md, status, template_id, entry_count, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 'draft', ?, ?, ?, ?)`,
    [
      input.kind,
      input.period_start,
      input.period_end,
      input.title,
      input.content_md,
      input.template_id,
      input.entry_count,
      stamp,
      stamp,
    ],
  )
  return Number(result.lastInsertId)
}

export async function updateReport(
  id: number,
  patch: { title?: string; content_md?: string; status?: ReportStatus },
): Promise<void> {
  const db = await getDb()
  const fields: string[] = []
  const args: unknown[] = []
  for (const [key, value] of Object.entries(patch)) {
    fields.push(`${key} = ?`)
    args.push(value)
  }
  if (!fields.length) return
  fields.push('updated_at = ?')
  args.push(nowStamp())
  args.push(id)
  await db.execute(`UPDATE report SET ${fields.join(', ')} WHERE id = ?`, args)
}

export async function deleteReport(id: number): Promise<void> {
  const db = await getDb()
  await db.execute('DELETE FROM report WHERE id = ?', [id])
}

export async function getTemplate(kind: PeriodKind): Promise<Template | null> {
  const db = await getDb()
  const rows = await db.select<Template[]>(
    'SELECT * FROM template WHERE kind = ? ORDER BY is_default DESC, id ASC LIMIT 1',
    [kind],
  )
  return rows[0] ?? null
}

export async function getTemplateById(id: number): Promise<Template | null> {
  const db = await getDb()
  const rows = await db.select<Template[]>('SELECT * FROM template WHERE id = ?', [id])
  return rows[0] ?? null
}

export async function listTemplates(kind?: PeriodKind): Promise<Template[]> {
  const db = await getDb()
  if (kind) {
    return db.select<Template[]>(
      'SELECT * FROM template WHERE kind = ? ORDER BY is_default DESC, id ASC',
      [kind],
    )
  }
  return db.select<Template[]>('SELECT * FROM template ORDER BY kind ASC, is_default DESC, id ASC')
}

export async function createTemplate(
  kind: PeriodKind,
  name: string,
  body: string,
  options: string = '{}',
): Promise<number> {
  const db = await getDb()
  const result = await db.execute(
    'INSERT INTO template (kind, name, body, options, is_default) VALUES (?, ?, ?, ?, 0)',
    [kind, name, body, options],
  )
  return Number(result.lastInsertId)
}

export async function updateTemplate(
  id: number,
  patch: Partial<Pick<Template, 'name' | 'body' | 'options'>>,
): Promise<void> {
  const db = await getDb()
  const fields: string[] = []
  const args: unknown[] = []
  if (patch.name !== undefined) {
    fields.push('name = ?')
    args.push(patch.name)
  }
  if (patch.body !== undefined) {
    fields.push('body = ?')
    args.push(patch.body)
  }
  if (patch.options !== undefined) {
    fields.push('options = ?')
    args.push(patch.options)
  }
  if (!fields.length) return
  await db.execute(`UPDATE template SET ${fields.join(', ')} WHERE id = ?`, [...args, id])
}

export async function setDefaultTemplate(id: number): Promise<void> {
  const db = await getDb()
  const rows = await db.select<Array<{ kind: string }>>('SELECT kind FROM template WHERE id = ?', [id])
  const kind = rows[0]?.kind
  if (!kind) return
  await db.execute('UPDATE template SET is_default = 0 WHERE kind = ?', [kind])
  await db.execute('UPDATE template SET is_default = 1 WHERE id = ?', [id])
}

/** 删除模板；若删的是默认模板，自动把同周期剩下的第一个设为默认 */
export async function deleteTemplate(id: number): Promise<void> {
  const db = await getDb()
  const rows = await db.select<Array<{ kind: string; is_default: number }>>(
    'SELECT kind, is_default FROM template WHERE id = ?',
    [id],
  )
  const target = rows[0]
  if (!target) return
  await db.execute('DELETE FROM template WHERE id = ?', [id])
  if (target.is_default) {
    const rest = await db.select<Array<{ id: number }>>(
      'SELECT id FROM template WHERE kind = ? ORDER BY id ASC LIMIT 1',
      [target.kind],
    )
    if (rest[0]) {
      await db.execute('UPDATE template SET is_default = 1 WHERE id = ?', [rest[0].id])
    }
  }
}

export async function getSetting(key: string): Promise<string | null> {
  const db = await getDb()
  const rows = await db.select<Array<{ value: string }>>('SELECT value FROM setting WHERE key = ?', [key])
  return rows[0]?.value ?? null
}

export async function setSetting(key: string, value: string): Promise<void> {
  const db = await getDb()
  await db.execute(
    'INSERT INTO setting (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    [key, value],
  )
}

export async function allEntries(): Promise<Entry[]> {
  return listEntries({})
}

/* ---------------- 任务 ---------------- */

export interface TaskQuery {
  status?: TaskStatus | 'all'
  projectId?: number | null
  today?: string
}

export async function listTasks(query: TaskQuery = {}): Promise<Task[]> {
  const db = await getDb()
  const today = query.today ?? todayDate()
  const where: string[] = []
  const args: unknown[] = []

  if (query.status && query.status !== 'all') {
    where.push('t.status = ?')
    args.push(query.status)
  }
  if (query.projectId != null) {
    where.push('t.project_id = ?')
    args.push(query.projectId)
  }

  const sql = `
    SELECT t.*,
      (SELECT u.progress FROM task_update u WHERE u.task_id = t.id ORDER BY u.entry_date DESC LIMIT 1) AS last_progress,
      (SELECT u.entry_date FROM task_update u WHERE u.task_id = t.id ORDER BY u.entry_date DESC LIMIT 1) AS last_update_date,
      (SELECT u.progress FROM task_update u WHERE u.task_id = t.id AND u.entry_date = ? LIMIT 1) AS today_progress
    FROM task t
    ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
    ORDER BY CASE t.status WHEN 'open' THEN 0 ELSE 1 END, t.id DESC
  `
  return db.select<Task[]>(sql, [today, ...args])
}

export async function createTask(title: string, projectId: number | null): Promise<number> {
  const db = await getDb()
  const result = await db.execute(
    `INSERT INTO task (project_id, title, status, created_at) VALUES (?, ?, 'open', ?)`,
    [projectId, title, nowStamp()],
  )
  return Number(result.lastInsertId)
}

export async function setTaskStatus(id: number, status: TaskStatus): Promise<void> {
  const db = await getDb()
  await db.execute('UPDATE task SET status = ?, completed_at = ? WHERE id = ?', [
    status,
    status === 'done' ? nowStamp() : null,
    id,
  ])
}

/** 结束任务，并自动生成一条【成果】记录（带上最近一条进展） */
export async function finishTask(task: Task): Promise<void> {
  if (task.status === 'done') return
  const db = await getDb()
  await db.execute("UPDATE task SET status = 'done', completed_at = ? WHERE id = ?", [nowStamp(), task.id])
  const latest = await db.select<Array<{ progress: string }>>(
    'SELECT progress FROM task_update WHERE task_id = ? ORDER BY entry_date DESC LIMIT 1',
    [task.id],
  )
  await createEntry({
    happened_at: nowStamp(),
    kind: 'result',
    content: task.title,
    progress: latest[0]?.progress ?? null,
    project_id: task.project_id,
    minutes: null,
    tags: [],
  })
}

export async function renameTask(id: number, title: string): Promise<void> {
  const db = await getDb()
  await db.execute('UPDATE task SET title = ? WHERE id = ?', [title, id])
}

export async function deleteTask(id: number): Promise<void> {
  const db = await getDb()
  await db.execute('DELETE FROM task_update WHERE task_id = ?', [id])
  await db.execute('DELETE FROM task WHERE id = ?', [id])
}

/** 写入某天的任务进展；内容为空则删除当天记录 */
export async function upsertTaskUpdate(taskId: number, entryDate: string, progress: string): Promise<void> {
  const db = await getDb()
  const text = progress.trim()
  if (!text) {
    await db.execute('DELETE FROM task_update WHERE task_id = ? AND entry_date = ?', [taskId, entryDate])
    return
  }
  const stamp = nowStamp()
  await db.execute(
    `INSERT INTO task_update (task_id, entry_date, progress, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(task_id, entry_date) DO UPDATE SET progress = excluded.progress, updated_at = excluded.updated_at`,
    [taskId, entryDate, text, stamp, stamp],
  )
}

export async function listTaskUpdates(start: string, end: string): Promise<TaskUpdateWithTask[]> {
  const db = await getDb()
  return db.select<TaskUpdateWithTask[]>(
    `SELECT u.*, t.title, t.project_id, t.status
     FROM task_update u JOIN task t ON t.id = u.task_id
     WHERE u.entry_date >= ? AND u.entry_date < ?
     ORDER BY u.entry_date ASC, t.id ASC`,
    [start, end],
  )
}
