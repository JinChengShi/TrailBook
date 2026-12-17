import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import dayjs from 'dayjs'
import type { PeriodKind, Report, Template } from '../types'
import { deleteReport, listReports, listTemplates } from '../db'
import { PERIOD_KINDS, PERIOD_LABEL, buildPeriod } from '../lib/period'
import { generateReportFor } from '../lib/generate'
import { Button, EmptyState, Field, Loading, Modal, Segmented } from '../components/ui'
import { IconFile, IconPlus } from '../components/icons'

export default function Reports() {
  const navigate = useNavigate()
  const [reports, setReports] = useState<Report[]>([])
  const [loading, setLoading] = useState(true)
  const [open, setOpen] = useState(false)
  const [kind, setKind] = useState<PeriodKind>('weekly')
  const [anchor, setAnchor] = useState(dayjs().format('YYYY-MM-DD'))
  const [generating, setGenerating] = useState(false)
  const [templates, setTemplates] = useState<Template[]>([])
  const [templateId, setTemplateId] = useState<number | ''>('')

  const preview = useMemo(() => buildPeriod(kind, anchor), [kind, anchor])

  const load = useCallback(async () => {
    const rows = await listReports()
    setReports(rows)
    setLoading(false)
  }, [])

  useEffect(() => {
    load()
  }, [load])

  // 切换报告类型时，重新载入该周期的模板，默认选中默认模板
  useEffect(() => {
    let alive = true
    listTemplates(kind).then((rows) => {
      if (!alive) return
      setTemplates(rows)
      setTemplateId(rows.find((row) => row.is_default)?.id ?? rows[0]?.id ?? '')
    })
    return () => {
      alive = false
    }
  }, [kind])

  async function handleGenerate() {
    setGenerating(true)
    try {
      const id = await generateReportFor(kind, anchor, templateId === '' ? undefined : Number(templateId))
      setOpen(false)
      navigate(`/reports/${id}`)
    } finally {
      setGenerating(false)
    }
  }

  return (
    <div className="fade-in">
      <div className="mb-6 flex items-end justify-between">
        <div>
          <h1 className="display text-display font-semibold tracking-[-0.01em] text-ink">报告</h1>
          <p className="mt-2 text-meta leading-5 text-ink-3">
            日报、周报、月报、季报、年报，由记录自动汇总，生成后即为快照。快照不会随原始记录自动更新，修改记录后需要重新生成报告。
          </p>
        </div>
        <Button variant="primary" onClick={() => setOpen(true)}>
          <IconPlus size={14} />
          新建报告
        </Button>
      </div>

      {loading ? (
        <Loading />
      ) : reports.length === 0 ? (
        <EmptyState
          title="还没有生成过报告"
          hint="先记几条工作条目，然后一键生成日报或周报。"
          action={
            <Button variant="primary" onClick={() => setOpen(true)}>
              新建报告
            </Button>
          }
        />
      ) : (
        <div className="grid gap-3">
          {reports.map((report) => (
            <div
              key={report.id}
              className="card group flex cursor-pointer items-center gap-4 p-4 transition-colors hover:border-line-strong hover:bg-elevated"
              onClick={() => navigate(`/reports/${report.id}`)}
            >
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[6px] bg-subtle-strong">
                <IconFile size={16} className="text-ink-2" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="truncate text-body font-semibold text-ink">{report.title}</span>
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
                <div className="mt-1 flex items-center gap-3 text-meta text-ink-3">
                  <span>{PERIOD_LABEL[report.kind]}</span>
                  <span className="text-line">|</span>
                  <span>
                    {report.period_start} — {report.period_end}
                  </span>
                  <span className="text-line">|</span>
                  <span>{report.entry_count} 条记录</span>
                </div>
              </div>
              <button
                className="btn btn-quiet btn-sm opacity-0 transition-opacity hover:text-danger group-hover:opacity-100"
                onClick={async (event) => {
                  event.stopPropagation()
                  await deleteReport(report.id)
                  load()
                }}
              >
                删除
              </button>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={open}
        title="新建报告"
        onClose={() => setOpen(false)}
        footer={
          <>
            <Button onClick={() => setOpen(false)}>取消</Button>
            <Button variant="primary" onClick={handleGenerate} disabled={generating}>
              {generating ? '生成中…' : '生成报告'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="报告类型">
            <Segmented
              value={kind}
              onChange={setKind}
              options={PERIOD_KINDS.map((k) => ({ value: k, label: PERIOD_LABEL[k] }))}
              size="md"
            />
          </Field>
          <Field label="使用模板">
            <select
              className="input"
              value={templateId}
              onChange={(e) => setTemplateId(e.target.value ? Number(e.target.value) : '')}
              disabled={templates.length === 0}
            >
              {templates.length === 0 ? (
                <option value="">该周期暂无模板</option>
              ) : (
                templates.map((tpl) => (
                  <option key={tpl.id} value={tpl.id}>
                    {tpl.name}
                    {tpl.is_default ? '（默认）' : ''}
                  </option>
                ))
              )}
            </select>
          </Field>
          <Field label="以哪一天为准" hint="用于定位所属的周 / 月 / 季度 / 年度">
            <input
              type="date"
              className="input"
              value={anchor}
              onChange={(e) => setAnchor(e.target.value || dayjs().format('YYYY-MM-DD'))}
            />
          </Field>
          <div className="rounded-lg bg-subtle p-3">
            <div className="text-body font-medium text-ink">{preview.title}</div>
            <div className="mt-1 text-meta text-ink-3">
              区间：{preview.start} — {preview.end}
            </div>
            <div className="mt-1 text-micro text-ink-3/80">
              若该周期已有报告，将直接打开已有报告，不会重复生成。
            </div>
          </div>
        </div>
      </Modal>
    </div>
  )
}
