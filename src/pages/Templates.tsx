import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { PeriodKind, Template, TemplateOptions } from '../types'
import { DEFAULT_TEMPLATE_OPTIONS, parseTemplateOptions } from '../types'
import {
  createTemplate,
  deleteTemplate,
  listTemplates,
  setDefaultTemplate,
  updateTemplate,
} from '../db'
import { PERIOD_KINDS, PERIOD_LABEL } from '../lib/period'
import { Button, Loading, PageHeader, Segmented, Toast } from '../components/ui'
import { IconPlus } from '../components/icons'
import { useConfirmDelete } from '../lib/useConfirmDelete'

const OPTION_ITEMS: Array<{ key: keyof TemplateOptions; label: string; hint: string }> = [
  { key: 'hours', label: '工时', hint: '条目后显示（1.5 小时）与累计投入' },
  { key: 'progress', label: '进展', hint: '条目下方显示进展 / 完成情况' },
  { key: 'tags', label: '标签', hint: '条目后追加 #标签' },
  { key: 'tasks', label: '任务进展', hint: '包含任务每天的进展记录' },
  { key: 'next', label: '下期计划', hint: '包含计划条目与未结束任务' },
]

export default function Templates() {
  const [templates, setTemplates] = useState<Template[]>([])
  const [kind, setKind] = useState<PeriodKind>('daily')
  const [editingId, setEditingId] = useState<number | null>(null)
  const {
    pendingId: confirmDeleteId,
    buttonRef: deleteButtonRef,
    request: requestDelete,
    cancel: cancelDelete,
  } = useConfirmDelete<number>()
  const [tplName, setTplName] = useState('')
  const [body, setBody] = useState('')
  const [options, setOptions] = useState<TemplateOptions>(DEFAULT_TEMPLATE_OPTIONS)
  const [loading, setLoading] = useState(true)
  const [toast, setToast] = useState('')
  const toastTimer = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (toastTimer.current) window.clearTimeout(toastTimer.current)
    }
  }, [])

  const load = useCallback(async () => {
    const rows = await listTemplates()
    setTemplates(rows)
    setLoading(false)
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const kindTemplates = useMemo(() => templates.filter((t) => t.kind === kind), [templates, kind])

  // 模板实时预览：用示例数据替换占位符
  const previewBody = useMemo(() => {
    const sample: Record<string, string> = {
      title: '[示例] 本周工作周报',
      range: '2026-12-01 — 2026-12-07',
      count: '12',
      minutes: '18.5 小时',
      active_days: '5',
      summary: '本周主要推进接口联调与问题修复，整体按计划进行。',
      highlights: '- 完成登录模块联调\n- 修复 3 个线上问题',
      by_project: '### 迹本 TrailBook\n- 完成报告模板改造\n\n### 客户 A\n- 接口联调推进至 80%',
      by_project_compact:
        '1、迹本 TrailBook：\n　　完成报告模板改造->已上线\n　　报告导出->支持 Word / PDF / Markdown\n2、客户 A：\n　　接口联调->推进至 80%',
      issues: '- 测试环境不稳定，偶发超时',
      next: '- 完成剩余用例验证\n- 准备下个版本发布',
    }
    return body.replace(/\{\{(\w+)\}\}/g, (_, key: string) => sample[key] ?? `{{${key}}}`)
  }, [body])

  // 当前选中的模板不属于该周期时，自动切换到默认模板
  useEffect(() => {
    if (editingId && templates.some((t) => t.id === editingId && t.kind === kind)) return
    const target = templates
      .filter((t) => t.kind === kind)
      .sort((a, b) => b.is_default - a.is_default)[0]
    if (target) {
      setEditingId(target.id)
      setTplName(target.name)
      setBody(target.body)
      setOptions(parseTemplateOptions(target.options))
    } else {
      setEditingId(null)
      setTplName('')
      setBody('')
    }
  }, [kind, templates, editingId])

  function flash(message: string) {
    setToast(message)
    if (toastTimer.current) window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(''), 2500)
  }

  function selectTemplate(tpl: Template) {
    setEditingId(tpl.id)
    setTplName(tpl.name)
    setBody(tpl.body)
    setOptions(parseTemplateOptions(tpl.options))
  }

  async function handleSaveTemplate() {
    if (!editingId) return
    await updateTemplate(editingId, {
      name: tplName.trim() || '未命名模板',
      body,
      options: JSON.stringify(options),
    })
    flash('模板已保存')
    load()
  }

  async function handleNewTemplate() {
    const base = kindTemplates.find((t) => t.id === editingId) ?? kindTemplates[0]
    const id = await createTemplate(
      kind,
      `未命名模板 ${kindTemplates.length + 1}`,
      base?.body ?? '',
      base?.options ?? '{}',
    )
    const rows = await listTemplates()
    setTemplates(rows)
    const created = rows.find((row) => row.id === id)
    if (created) selectTemplate(created)
    flash('已新建模板')
  }

  async function handleSetDefault(id: number) {
    await setDefaultTemplate(id)
    await load()
    flash('已设为默认模板')
  }

  async function handleDeleteTemplate(id: number) {
    await deleteTemplate(id)
    await load()
    flash('模板已删除')
  }

  if (loading) return <Loading />

  return (
    <>
      <div className="fade-in mx-auto w-full max-w-[860px]">
        <PageHeader
          title="模板"
          subtitle="同一周期可以有多套模板，生成报告时选用。用 {{占位符}} 控制排版，可用：title、range、count、minutes、active_days、summary、highlights、by_project（分项目带类型）、by_project_compact（编号 + 任务->状态）、issues、next。"
          actions={
            <Button size="sm" onClick={handleNewTemplate}>
              <IconPlus size={12} />
              新建模板
            </Button>
          }
        />

        <section className="card p-4">
          <Segmented
            value={kind}
            onChange={setKind}
            options={PERIOD_KINDS.map((k) => ({ value: k, label: PERIOD_LABEL[k] }))}
            size="sm"
          />

          <div className="mt-3 space-y-1">
            {kindTemplates.map((tpl) => {
              const active = tpl.id === editingId
              return (
                <div
                  key={tpl.id}
                  className={`group flex items-center gap-2 rounded-lg px-3 py-2 transition-colors ${
                    active ? 'bg-subtle-strong' : 'hover:bg-subtle'
                  }`}
                >
                  <button
                    className="min-w-0 flex-1 truncate text-left text-body text-ink"
                    onClick={() => selectTemplate(tpl)}
                  >
                    {tpl.name}
                  </button>
                  {tpl.is_default ? <span className="chip bg-subtle text-ink-2">默认</span> : null}
                  <div className="flex shrink-0 items-center gap-1">
                    {!tpl.is_default && (
                      <button className="btn btn-quiet btn-sm" onClick={() => handleSetDefault(tpl.id)}>
                        设为默认
                      </button>
                    )}
                    {kindTemplates.length > 1 && (
                      <button
                        ref={confirmDeleteId === tpl.id ? deleteButtonRef : undefined}
                        className="btn btn-quiet btn-sm hover:text-danger"
                        onClick={() => {
                          if (confirmDeleteId === tpl.id) {
                            cancelDelete()
                            handleDeleteTemplate(tpl.id)
                          } else {
                            requestDelete(tpl.id)
                          }
                        }}
                      >
                        {confirmDeleteId === tpl.id ? '确认删除' : '删除'}
                      </button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>

          {editingId ? (
            <div className="mt-4 border-t border-line/70 pt-4">
              <div className="flex items-center gap-2">
                <input
                  className="input h-8 max-w-[240px] text-body"
                  value={tplName}
                  onChange={(e) => setTplName(e.target.value)}
                  placeholder="模板名称"
                />
                <Button variant="primary" size="sm" className="ml-auto" onClick={handleSaveTemplate}>
                  保存模板
                </Button>
              </div>

              <div className="mt-3">
                <span className="text-meta font-medium text-ink-2">包含内容</span>
                <div className="mt-2 flex flex-wrap gap-2">
                  {OPTION_ITEMS.map((item) => {
                    const on = options[item.key]
                    return (
                      <button
                        key={item.key}
                        title={item.hint}
                        onClick={() => setOptions({ ...options, [item.key]: !on })}
                        className={`rounded-full border px-3 py-1 text-meta transition-colors ${
                          on
                            ? 'border-accent/45 bg-accent-soft text-accent'
                            : 'border-line bg-surface text-ink-3 hover:border-line-strong hover:text-ink hover:bg-subtle'
                        }`}
                      >
                        {on ? '✓ ' : ''}
                        {item.label}
                      </button>
                    )
                  })}
                </div>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-3">
                <div>
                  <span className="mb-2 block text-meta font-medium text-ink-2">模板内容</span>
                  <textarea
                    className="textarea h-[320px] font-mono text-meta leading-6"
                    value={body}
                    onChange={(e) => setBody(e.target.value)}
                    spellCheck={false}
                  />
                </div>
                <div>
                  <span className="mb-2 block text-meta font-medium text-ink-2">实时预览 · 示例数据</span>
                  <div className="h-[320px] overflow-auto rounded-[6px] border border-line bg-field p-4">
                    <pre className="whitespace-pre-wrap font-sans text-body leading-6 text-ink-2">
                      {previewBody}
                    </pre>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <p className="mt-4 border-t border-line/70 pt-4 text-meta text-ink-3">该周期还没有模板。</p>
          )}
        </section>
      </div>
      <Toast message={toast} />
    </>
  )
}
