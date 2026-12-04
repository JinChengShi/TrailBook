import { useCallback, useEffect, useRef, useState } from 'react'
import { invoke } from '@tauri-apps/api/core'
import {
  allEntries,
  listProjects,
  listReports,
  listTaskUpdates,
  listTasks,
  listTemplates,
} from '../db'
import { buildBackupJson, buildEntriesMarkdown, saveTextFile } from '../lib/export'
import { Button, Loading, PageHeader, Toast } from '../components/ui'
import { IconDownload, IconFolder } from '../components/icons'
import { DEFAULT_AI, loadAiConfig, saveAiConfig, testAi, type AiConfig } from '../lib/ai'

export default function Settings() {
  const [dataDir, setDataDir] = useState('')
  const [loading, setLoading] = useState(true)
  const [toast, setToast] = useState('')
  const [busy, setBusy] = useState('')
  const [ai, setAi] = useState<AiConfig>(DEFAULT_AI)
  const toastTimer = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (toastTimer.current) window.clearTimeout(toastTimer.current)
    }
  }, [])

  const load = useCallback(async () => {
    const [dir, aiConfig] = await Promise.all([
      invoke<string>('data_dir').catch(() => ''),
      loadAiConfig(),
    ])
    setDataDir(dir)
    setAi(aiConfig)
    setLoading(false)
  }, [])

  useEffect(() => {
    load()
  }, [load])

  function flash(message: string) {
    setToast(message)
    if (toastTimer.current) window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(''), 2500)
  }

  async function handleSaveAi() {
    await saveAiConfig(ai)
    flash('AI 配置已保存')
  }

  async function handleTestAi() {
    setBusy('ai')
    try {
      await saveAiConfig(ai)
      const reply = await testAi(ai)
      flash(`连接正常：${reply}`)
    } catch (error) {
      flash(`连接失败：${(error as Error).message}`)
    } finally {
      setBusy('')
    }
  }

  async function handleExportEntries() {
    setBusy('entries')
    try {
      const [entries, projects, taskUpdates] = await Promise.all([
        allEntries(),
        listProjects(true),
        listTaskUpdates('0000-01-01', '9999-12-31'),
      ])
      const content = buildEntriesMarkdown(entries, projects, taskUpdates)
      const path = await saveTextFile(`迹本-工作记录-${new Date().toISOString().slice(0, 10)}.md`, content)
      if (path) flash('已导出 Markdown')
    } finally {
      setBusy('')
    }
  }

  async function handleExportBackup() {
    setBusy('backup')
    try {
      const [entries, projects, reports, tasks, taskUpdates, templates] = await Promise.all([
        allEntries(),
        listProjects(true),
        listReports(),
        listTasks({ status: 'all' }),
        listTaskUpdates('0000-01-01', '9999-12-31'),
        listTemplates(),
      ])
      const content = buildBackupJson(entries, projects, reports, tasks, taskUpdates, templates)
      const path = await saveTextFile(`迹本-备份-${new Date().toISOString().slice(0, 10)}.json`, content)
      if (path) flash('已导出备份')
    } finally {
      setBusy('')
    }
  }

  if (loading) return <Loading />

  return (
    <>
      <div className="fade-in mx-auto w-full max-w-[860px]">
        <PageHeader title="设置" subtitle="数据、导出与 AI 配置。" />

        <section className="card mb-4 p-4">
          <h2 className="text-heading font-semibold text-ink">数据位置</h2>
          <p className="mt-1 text-meta text-ink-3">所有记录保存在本机 SQLite 数据库中，不会上传。</p>
          <div className="mt-3 flex items-center gap-2">
            <code className="min-w-0 flex-1 truncate rounded-lg bg-subtle px-3 py-2 font-mono text-meta text-ink-2">
              {dataDir || '读取中…'}
            </code>
            <Button onClick={() => dataDir && invoke('open_dir', { path: dataDir })} disabled={!dataDir}>
              <IconFolder size={13} />
              打开目录
            </Button>
          </div>
        </section>

        <section className="card mb-4 p-4">
          <h2 className="text-heading font-semibold text-ink">导出</h2>
          <p className="mt-1 text-meta text-ink-3">
            记录随时可以带走：Markdown 便于归档阅读，JSON 便于完整备份。
          </p>
          <div className="mt-3 flex gap-2">
            <Button onClick={handleExportEntries} disabled={busy === 'entries'}>
              <IconDownload size={13} />
              {busy === 'entries' ? '导出中…' : '导出全部记录（Markdown）'}
            </Button>
            <Button onClick={handleExportBackup} disabled={busy === 'backup'}>
              <IconDownload size={13} />
              {busy === 'backup' ? '导出中…' : '导出备份（JSON）'}
            </Button>
          </div>
        </section>

        <section className="card p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-heading font-semibold text-ink">AI 润色</h2>
              <p className="mt-1 text-meta text-ink-3">
                兼容 OpenAI 接口的服务均可使用，例如 OpenAI、DeepSeek、通义千问、本地 Ollama。Key
                只保存在本机数据库。
              </p>
            </div>
            <Button variant="primary" size="sm" onClick={handleSaveAi}>
              保存
            </Button>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-3">
            <label className="block">
              <span className="mb-2 block text-meta font-medium text-ink-2">接口地址</span>
              <input
                className="input text-meta"
                placeholder="https://api.openai.com/v1"
                value={ai.baseUrl}
                onChange={(e) => setAi({ ...ai, baseUrl: e.target.value })}
              />
            </label>
            <label className="block">
              <span className="mb-2 block text-meta font-medium text-ink-2">模型</span>
              <input
                className="input text-meta"
                placeholder="gpt-4o-mini"
                value={ai.model}
                onChange={(e) => setAi({ ...ai, model: e.target.value })}
              />
            </label>
          </div>

          <label className="mt-3 block">
            <span className="mb-2 block text-meta font-medium text-ink-2">API Key</span>
            <div className="flex gap-2">
              <input
                type="password"
                className="input flex-1 font-mono text-meta"
                placeholder="sk-..."
                value={ai.apiKey}
                onChange={(e) => setAi({ ...ai, apiKey: e.target.value })}
              />
              <Button onClick={handleTestAi} disabled={busy === 'ai'}>
                {busy === 'ai' ? '测试中…' : '测试连接'}
              </Button>
            </div>
          </label>
        </section>
      </div>
      <Toast message={toast} />
    </>
  )
}
