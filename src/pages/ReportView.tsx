import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { marked } from 'marked'
import type { Report, Template } from '../types'
import {
  getReport,
  getTemplate,
  getTemplateById,
  listEntries,
  listProjects,
  listTaskUpdates,
  listTasks,
  updateReport,
} from '../db'
import { parseTemplateOptions } from '../types'
import { PERIOD_LABEL, buildPeriod } from '../lib/period'
import { buildReportMarkdown } from '../lib/report'
import { saveTextFile, saveWordFile, exportPdf } from '../lib/export'
import { buildReportHtml } from '../lib/print'
import { loadAiConfig, polishReport } from '../lib/ai'
import { Button, Loading } from '../components/ui'
import {
  IconArrowLeft,
  IconCheck,
  IconChevronDown,
  IconDownload,
  IconRefresh,
  IconSparkle,
} from '../components/icons'

export default function ReportView() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [report, setReport] = useState<Report | null>(null)
  const [content, setContent] = useState('')
  const [title, setTitle] = useState('')
  const [template, setTemplate] = useState<Template | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [status, setStatus] = useState('')
  const [regenerating, setRegenerating] = useState(false)
  const [exportOpen, setExportOpen] = useState(false)
  const [busy, setBusy] = useState('')

  const load = useCallback(async () => {
    if (!id) return
    const row = await getReport(Number(id))
    setReport(row)
    if (row) {
      setContent(row.content_md)
      setTitle(row.title)
      const tpl = row.template_id ? await getTemplateById(row.template_id) : await getTemplate(row.kind)
      setTemplate(tpl)
    }
    setLoading(false)
  }, [id])

  useEffect(() => {
    load()
  }, [load])

  const dirty = !!report && (content !== report.content_md || title !== report.title)

  const html = useMemo(() => {
    return marked.parse(content, { async: false }) as string
  }, [content])

  async function persist(nextStatus?: 'draft' | 'final') {
    if (!report) return
    setSaving(true)
    try {
      await updateReport(report.id, {
        title,
        content_md: content,
        status: nextStatus ?? report.status,
      })
      setStatus(nextStatus === 'final' ? '已定稿' : '已保存')
      setTimeout(() => setStatus(''), 2200)
      await load()
    } finally {
      setSaving(false)
    }
  }

  async function handleRegenerate() {
    if (!report) return
    setRegenerating(true)
    try {
      const period = buildPeriod(report.kind, report.period_start)
      const [entries, projects, taskUpdates, openTasks] = await Promise.all([
        listEntries({ start: period.startAt, end: period.endAt }),
        listProjects(true),
        listTaskUpdates(period.start, period.endAt),
        listTasks({ status: 'open' }),
      ])
      const next = buildReportMarkdown({
        period,
        entries,
        projects,
        template: template?.body,
        taskUpdates,
        openTasks,
        options: parseTemplateOptions(template?.options),
      })
      setContent(next)
      setStatus('已按当前记录重新汇总，记得保存')
      setTimeout(() => setStatus(''), 3000)
    } finally {
      setRegenerating(false)
    }
  }

  async function handleExport() {
    if (!report) return
    setExportOpen(false)
    await saveTextFile(`${title || report.title}.md`, content)
  }

  async function handleExportWord() {
    if (!report) return
    setExportOpen(false)
    setBusy('word')
    try {
      const { markdownToDocxBytes } = await import('../lib/docx-export')
      const bytes = await markdownToDocxBytes(content)
      const path = await saveWordFile(`${title || report.title}.docx`, bytes)
      if (path) {
        setStatus('已导出 Word')
        setTimeout(() => setStatus(''), 2500)
      }
    } catch (error) {
      setStatus(`导出失败：${(error as Error).message}`)
      setTimeout(() => setStatus(''), 4000)
    } finally {
      setBusy('')
    }
  }

  async function handleExportPdf() {
    if (!report) return
    setExportOpen(false)
    setBusy('pdf')
    try {
      const bodyHtml = marked.parse(content, { async: false }) as string
      const html = buildReportHtml(title || report.title, bodyHtml)
      const path = await exportPdf(`${title || report.title}.pdf`, html)
      if (path) {
        setStatus('已导出 PDF')
        setTimeout(() => setStatus(''), 2500)
      }
    } catch (error) {
      setStatus(`导出失败：${(error as Error).message}`)
      setTimeout(() => setStatus(''), 4000)
    } finally {
      setBusy('')
    }
  }

  async function handlePolish() {
    setBusy('ai')
    try {
      const config = await loadAiConfig()
      const next = await polishReport(config, title, content)
      setContent(next)
      setStatus('AI 已润色，确认后点保存')
      setTimeout(() => setStatus(''), 4000)
    } catch (error) {
      setStatus(`润色失败：${(error as Error).message}`)
      setTimeout(() => setStatus(''), 5000)
    } finally {
      setBusy('')
    }
  }

  if (loading) return <Loading />
  if (!report) {
    return (
      <div className="py-20 text-center text-body text-ink-3">
        报告不存在
        <div className="mt-4">
          <Button onClick={() => navigate('/reports')}>返回报告列表</Button>
        </div>
      </div>
    )
  }

  return (
    <div className="fade-in flex h-[calc(100vh-64px)] flex-col">
      <div className="mb-4 flex shrink-0 items-center gap-3">
        <button className="btn btn-quiet -ml-2" onClick={() => navigate('/reports')} aria-label="返回">
          <IconArrowLeft size={16} />
        </button>
        <div className="min-w-0 flex-1">
          <input
            className="w-full truncate border-none bg-transparent text-display font-semibold tracking-[-0.01em] text-ink outline-none"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <div className="mt-1 flex items-center gap-2 text-meta text-ink-3">
            <span>{PERIOD_LABEL[report.kind]}</span>
            <span className="text-line">|</span>
            <span>
              {report.period_start} — {report.period_end}
            </span>
            <span className="text-line">|</span>
            <span>{report.entry_count} 条原始记录</span>
            <span
              className="chip"
              style={
                report.status === 'final'
                  ? { background: 'transparent', color: 'var(--color-accent)', padding: 0 }
                  : { background: 'transparent', color: 'var(--color-ink-3)', padding: 0 }
              }
            >
              {report.status === 'final' ? '已定稿' : '草稿'}
            </span>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {status && <span className="mr-1 max-w-[220px] truncate text-meta text-accent">{status}</span>}
          <Button onClick={handleRegenerate} disabled={regenerating || !!busy} title="按当前记录重新汇总">
            <IconRefresh size={13} />
            {regenerating ? '汇总中' : '重新汇总'}
          </Button>
          <Button onClick={handlePolish} disabled={!!busy} title="调用 AI 润色当前内容">
            <IconSparkle size={13} />
            {busy === 'ai' ? '润色中…' : 'AI 润色'}
          </Button>
          <div className="relative">
            <Button onClick={() => setExportOpen((value) => !value)} disabled={!!busy}>
              <IconDownload size={13} />
              {busy === 'word' || busy === 'pdf' ? '导出中…' : '导出'}
              <IconChevronDown size={12} />
            </Button>
            {exportOpen && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setExportOpen(false)} />
                <div className="absolute right-0 top-[38px] z-40 w-44 overflow-hidden rounded-[10px] border border-line bg-surface py-1 shadow-[0_10px_30px_-10px_rgba(0,0,0,0.35)]">
                  <button className="menu-item" onClick={handleExportWord}>
                    Word 文档 (.docx)
                  </button>
                  <button className="menu-item" onClick={handleExportPdf}>
                    PDF 文档 (.pdf)
                  </button>
                  <button className="menu-item" onClick={handleExport}>
                    Markdown (.md)
                  </button>
                </div>
              </>
            )}
          </div>
          <Button onClick={() => persist()} disabled={saving || !dirty}>
            保存
          </Button>
          <Button variant="primary" onClick={() => persist('final')} disabled={saving}>
            <IconCheck size={13} />
            {report.status === 'final' ? '更新定稿' : '定稿'}
          </Button>
        </div>
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-2 gap-3">
        <div className="card flex min-h-0 flex-col overflow-hidden">
          <div className="flex shrink-0 items-center justify-between border-b border-line px-4 py-2">
            <span className="text-micro font-medium tracking-wide text-ink-3">MARKDOWN</span>
            <span className="text-micro text-ink-3/80">{content.length} 字</span>
          </div>
          <textarea
            className="h-full w-full flex-1 resize-none bg-transparent px-4 py-3 font-mono text-body leading-6 text-ink outline-none"
            value={content}
            onChange={(e) => setContent(e.target.value)}
            spellCheck={false}
          />
        </div>
        <div className="card flex min-h-0 flex-col overflow-hidden">
          <div className="flex shrink-0 items-center justify-between border-b border-line px-4 py-2">
            <span className="text-micro font-medium tracking-wide text-ink-3">预览</span>
          </div>
          <div className="md-body h-full overflow-y-auto px-6 py-4" dangerouslySetInnerHTML={{ __html: html }} />
        </div>
      </div>
    </div>
  )
}
