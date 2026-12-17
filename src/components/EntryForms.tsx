import { useEffect, useState, type ReactNode } from 'react'
import type { Entry, EntryDraft, EntryKind, Project } from '../types'
import { createEntry, createTask, listAllTags, updateEntry } from '../db'
import { KIND_COLOR, KIND_LABEL, KIND_ORDER } from '../lib/report'
import { fmtHours, fmtMinutes, parseTags, stampForDate, todayDate } from '../lib/utils'
import { cn } from '../lib/utils'
import { Button, Field, Modal, Segmented } from './ui'
import { IconTrash } from './icons'
import { useConfirmDelete } from '../lib/useConfirmDelete'

function toInputValue(stamp: string): string {
  return stamp.replace(' ', 'T')
}

function fromInputValue(value: string): string {
  return value.replace('T', ' ')
}

/** 小时输入：只保留数字和一个小数点 */
function sanitizeHours(raw: string): string {
  const cleaned = raw.replace(/[^\d.]/g, '')
  const [head, ...rest] = cleaned.split('.')
  return rest.length ? `${head}.${rest.join('')}` : head
}

function hoursToMinutes(raw: string): number | null {
  const value = Number(raw)
  return Number.isFinite(value) && value > 0 ? Math.round(value * 60) : null
}

/** 标签输入，按最后一段联想历史标签，避免「复盘 / 复盘工作」这类碎片 */
function TagInput({
  value,
  onChange,
  suggestions,
  placeholder,
  title,
  className,
  wrapClassName,
  bare,
}: {
  value: string
  onChange: (next: string) => void
  suggestions: string[]
  placeholder?: string
  title?: string
  className?: string
  wrapClassName?: string
  /** 放在 .field-mini 里时用：去掉自己的边框和内边距，只留内容 */
  bare?: boolean
}) {  const [open, setOpen] = useState(false)
  const token = (value.split(/[,，、]/).pop() ?? '').trim()
  const used = new Set(value.split(/[,，、\s]+/).map((tag) => tag.trim()).filter(Boolean))
  const matches = token
    ? suggestions.filter((tag) => !used.has(tag) && tag.toLowerCase().includes(token.toLowerCase())).slice(0, 6)
    : []

  function pick(tag: string) {
    const parts = value.split(/[,，、]/)
    parts[parts.length - 1] = tag
    onChange(parts.join(','))
    setOpen(false)
  }

  return (
    <div className={cn('relative', wrapClassName)}>
      <input
        className={cn(bare ? 'w-full bg-transparent text-meta text-ink outline-none' : 'input w-full', className)}
        placeholder={placeholder}
        title={title}
        value={value}
        onChange={(e) => {
          onChange(e.target.value)
          setOpen(true)
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
      />
      {open && matches.length > 0 ? (
        <div className="absolute left-0 right-0 z-20 mt-1 overflow-hidden rounded-lg border border-line bg-surface py-1 shadow-lg">
          {matches.map((tag) => (
            <button
              key={tag}
              className="block w-full px-3 py-2 text-left text-meta text-ink-2 transition-colors hover:bg-subtle"
              onMouseDown={(e) => {
                e.preventDefault()
                pick(tag)
              }}
            >
              #{tag}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  )
}

export function KindPicker({
  value,
  onChange,
  size = 'sm',
}: {
  value: EntryKind
  onChange: (next: EntryKind) => void
  size?: 'sm' | 'md'
}) {
  return (
    <Segmented
      size={size}
      value={value}
      onChange={onChange}
      options={KIND_ORDER.map((kind) => ({ value: kind, label: KIND_LABEL[kind], color: KIND_COLOR[kind] }))}
    />
  )
}

/** 行内迷你字段：外壳画一圈边框，label 灰、值黑，整行读起来是「一组」 */
function MiniField({
  label,
  children,
  grow,
  title,
}: {
  label: string
  children: ReactNode
  grow?: boolean
  title?: string
}) {
  return (
    <label className={cn('field-mini', grow && 'field-mini--grow')} title={title}>
      <span className="shrink-0">{label}</span>
      {children}
    </label>
  )
}

export function QuickCapture({
  projects,
  onSaved,
  date,
  onDateChange,
}: {
  projects: Project[]
  onSaved: () => void
  /** 页面当前查看的日期，与日期选择器双向联动 */
  date: string
  onDateChange: (next: string) => void
}) {
  const isToday = date === todayDate()
  const [content, setContent] = useState('')
  const [progress, setProgress] = useState('')
  const [kind, setKind] = useState<EntryKind>('progress')
  const [projectId, setProjectId] = useState('')
  const [hours, setHours] = useState('')
  const [tags, setTags] = useState('')
  const [makeTask, setMakeTask] = useState(false)
  const [tagOptions, setTagOptions] = useState<string[]>([])
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    listAllTags().then(setTagOptions)
  }, [])

  async function submit() {
    const text = content.trim()
    if (!text || saving) return
    setSaving(true)
    try {
      const project = projectId ? Number(projectId) : null
      await createEntry({
        happened_at: stampForDate(date),
        kind,
        content: text,
        progress: progress.trim() || null,
        project_id: project,
        minutes: hoursToMinutes(hours),
        tags: parseTags(tags),
      })
      if (kind === 'plan' && makeTask) {
        await createTask(text, project)
      }
      setContent('')
      setProgress('')
      setHours('')
      setTags('')
      setMakeTask(false)
      setTagOptions(await listAllTags())
      onSaved()
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="card p-4 pb-3 transition-shadow focus-within:border-line-strong">
      <textarea
        className="w-full resize-none bg-transparent px-1 py-1.5 text-heading leading-[1.75] text-ink outline-none placeholder:text-ink-3/80"
        rows={2}
        placeholder={isToday ? '今天做了什么？记一条…' : '这一天做了什么？记一条…'}
        value={content}
        onChange={(e) => setContent(e.target.value)}
        onKeyDown={(e) => {
          if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
            e.preventDefault()
            submit()
          }
        }}
      />
      <div className="mt-1 flex items-start gap-2 rounded-[6px] bg-subtle px-3 py-2">
        <span className="mt-1 shrink-0 text-micro font-medium tracking-[0.06em] text-ink-3">进展</span>
        <textarea
          className="w-full resize-none bg-transparent text-body leading-6 text-ink outline-none placeholder:text-ink-3/70"
          rows={1}
          placeholder={isToday ? '补充今天的进展或完成情况（可选）' : '补充这一天的进展或完成情况（可选）'}
          value={progress}
          onChange={(e) => setProgress(e.target.value)}
        />
      </div>

      {/* 第一行：选类型 + 提交。动作和类型同一行，视线不用在上下两行之间来回跳 */}
      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line/70 pt-3">
        <span title="类型决定这条记录写进报告的哪一节：成果→关键成果，问题→问题与风险，计划→下期计划，进展→分项进展">
          <KindPicker value={kind} onChange={setKind} size="md" />
        </span>
        <div className="ml-auto flex flex-wrap items-center gap-3">
          {kind === 'plan' && (
            <label
              className="flex shrink-0 cursor-pointer items-center gap-2 text-meta text-ink-3"
              title="勾选后这条计划会同时出现在「在办任务」里，明天可以接着补进展"
            >
              <input
                type="checkbox"
                className="h-3.5 w-3.5 accent-[var(--color-accent)]"
                checked={makeTask}
                onChange={(e) => setMakeTask(e.target.checked)}
              />
              同时建为任务
            </label>
          )}
          <span className="shrink-0 text-tiny tracking-[0.04em] text-ink-3/80">Ctrl + Enter</span>
          <Button variant="primary" size="sm" className="shrink-0" onClick={submit} disabled={!content.trim() || saving}>
            {saving ? '记录中' : '记录'}
          </Button>
        </div>
      </div>

      {/* 第二行：归属信息。四个字段包成一组迷你字段，跟「记录类型」在视觉上分开 */}
      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        <MiniField label="项目" title="这条记录算在哪个项目下，留空即未归类">
          <select className="select" value={projectId} onChange={(e) => setProjectId(e.target.value)}>
            <option value="">未归类</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </MiniField>
        <MiniField label="日期" title="选哪天，页面就切到哪天的记录；跨零点记录也能归到实际处理的那一天">
          <input
            type="date"
            className="input num"
            value={date}
            onChange={(e) => onDateChange(e.target.value || todayDate())}
          />
        </MiniField>
        <MiniField label="工时" title="按小时填写，可带小数，如 0.5">
          <input
            className="input num w-8 text-right"
            placeholder="—"
            inputMode="decimal"
            value={hours}
            onChange={(e) => setHours(sanitizeHours(e.target.value))}
          />
          {hours ? <span className="shrink-0 pl-0.5">小时</span> : null}
        </MiniField>
        <MiniField label="#" grow title="自由标记，用于检索；输入时会联想历史标签">
          <TagInput
            bare
            placeholder="标签，如 客户A、复盘"
            value={tags}
            onChange={setTags}
            suggestions={tagOptions}
          />
        </MiniField>
      </div>
    </div>
  )
}

export function EntryEditModal({
  entry,
  projects,
  onClose,
  onSaved,
}: {
  entry: Entry | null
  projects: Project[]
  onClose: () => void
  onSaved: () => void
}) {
  const [content, setContent] = useState('')
  const [progress, setProgress] = useState('')
  const [kind, setKind] = useState<EntryKind>('progress')
  const [projectId, setProjectId] = useState('')
  const [hours, setHours] = useState('')
  const [tags, setTags] = useState('')
  const [happenedAt, setHappenedAt] = useState('')
  const [tagOptions, setTagOptions] = useState<string[]>([])
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!entry) return
    setContent(entry.content)
    setProgress(entry.progress ?? '')
    setKind(entry.kind)
    setProjectId(entry.project_id ? String(entry.project_id) : '')
    setHours(entry.minutes ? fmtHours(entry.minutes) : '')
    setTags(entry.tags ?? '')
    setHappenedAt(toInputValue(entry.happened_at))
    listAllTags().then(setTagOptions)
  }, [entry])

  async function submit() {
    if (!entry) return
    const text = content.trim()
    if (!text) return
    setSaving(true)
    try {
      const draft: EntryDraft = {
        happened_at: fromInputValue(happenedAt || toInputValue(entry.happened_at)),
        kind,
        content: text,
        progress: progress.trim() || null,
        project_id: projectId ? Number(projectId) : null,
        minutes: hoursToMinutes(hours),
        tags: parseTags(tags),
      }
      await updateEntry(entry.id, draft)
      onSaved()
      onClose()
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={!!entry}
      title="编辑记录"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>取消</Button>
          <Button variant="primary" onClick={submit} disabled={saving || !content.trim()}>
            保存
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="内容">
          <textarea
            className="textarea min-h-[96px] text-body"
            value={content}
            onChange={(e) => setContent(e.target.value)}
          />
        </Field>
        <Field label="今日进展 / 完成情况" hint="可选，会附在报告条目下">
          <textarea
            className="textarea min-h-[72px] text-body"
            placeholder="例如：接口联调完成，剩余 2 个用例待验证"
            value={progress}
            onChange={(e) => setProgress(e.target.value)}
          />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="时间">
            <input
              type="datetime-local"
              className="input"
              value={happenedAt}
              onChange={(e) => setHappenedAt(e.target.value)}
            />
          </Field>
          <Field label="工时（小时）">
            <input
              className="input"
              inputMode="decimal"
              placeholder="可留空，如 0.5"
              value={hours}
              onChange={(e) => setHours(sanitizeHours(e.target.value))}
            />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="项目">
            <select className="select" value={projectId} onChange={(e) => setProjectId(e.target.value)}>
              <option value="">未归类</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="标签">
            <TagInput
              placeholder="逗号分隔，输入时联想历史标签"
              value={tags}
              onChange={setTags}
              suggestions={tagOptions}
            />
          </Field>
        </div>
        <Field label="类型">
          <KindPicker value={kind} onChange={setKind} size="md" />
        </Field>
      </div>
    </Modal>
  )
}

export function EntryRow({
  entry,
  project,
  onEdit,
  onDelete,
}: {
  entry: Entry
  project?: Project
  onEdit: () => void
  onDelete: () => void
}) {
  const { pendingId, buttonRef, request, cancel } = useConfirmDelete<number>()
  const confirming = pendingId === entry.id

  const tags = entry.tags ? entry.tags.split(',').filter(Boolean) : []

  return (
    <div className="row-card group flex gap-3 px-4 py-3">
      <div className="w-11 shrink-0 pt-1 font-mono text-micro text-ink-3">{entry.happened_at.slice(11, 16)}</div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          {/* 类型色只上在文字上：同一个 moss 色套五种类型，等于没区分；
              加彩色底则一行里出现两块同色，反而更吵 */}
          <span className="chip" style={{ background: 'transparent', color: KIND_COLOR[entry.kind], padding: 0 }}>
            {KIND_LABEL[entry.kind]}
          </span>
          {project && (
            <span className="flex items-center gap-1 text-micro text-ink-3">
              <span className="h-1.5 w-1.5 rounded-full" style={{ background: project.color }} />
              {project.name}
            </span>
          )}
          {entry.minutes ? <span className="text-micro text-ink-3">{fmtMinutes(entry.minutes)}</span> : null}
          {tags.map((tag) => (
            <span key={tag} className="text-micro text-ink-3">
              #{tag}
            </span>
          ))}
        </div>
        <p className="mt-1 whitespace-pre-wrap text-body leading-6 text-ink">{entry.content}</p>
        {entry.progress ? (
          <p className="mt-2 whitespace-pre-wrap border-l-2 border-line pl-3 text-body leading-5 text-ink-2">
            <span className="mr-1 text-micro text-ink-3">进展</span>
            {entry.progress}
          </p>
        ) : null}
      </div>
      <div className="flex shrink-0 items-start gap-1 opacity-0 transition-opacity group-hover:opacity-100">
        <button className="btn btn-quiet btn-sm" onClick={onEdit}>
          编辑
        </button>
        <button
          ref={buttonRef}
          className={cn('btn btn-quiet btn-sm', confirming && 'text-danger')}
          onClick={() => {
            if (confirming) {
              cancel()
              onDelete()
            } else {
              request(entry.id)
            }
          }}
        >
          {confirming ? (
            '确认删除'
          ) : (
            <IconTrash size={13} />
          )}
        </button>
      </div>
    </div>
  )
}
