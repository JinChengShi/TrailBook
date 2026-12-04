import { invoke } from '@tauri-apps/api/core'
import { getSetting, setSetting } from '../db'

export interface AiConfig {
  baseUrl: string
  model: string
  apiKey: string
}

export const DEFAULT_AI: AiConfig = {
  baseUrl: 'https://api.openai.com/v1',
  model: 'gpt-4o-mini',
  apiKey: '',
}

const KEYS = {
  baseUrl: 'ai.base_url',
  model: 'ai.model',
  apiKey: 'ai.api_key',
}

export async function loadAiConfig(): Promise<AiConfig> {
  const [baseUrl, model, apiKey] = await Promise.all([
    getSetting(KEYS.baseUrl),
    getSetting(KEYS.model),
    getSetting(KEYS.apiKey),
  ])
  return {
    baseUrl: baseUrl || DEFAULT_AI.baseUrl,
    model: model || DEFAULT_AI.model,
    apiKey: apiKey || '',
  }
}

export async function saveAiConfig(config: AiConfig): Promise<void> {
  await Promise.all([
    setSetting(KEYS.baseUrl, config.baseUrl.trim()),
    setSetting(KEYS.model, config.model.trim()),
    setSetting(KEYS.apiKey, config.apiKey.trim()),
  ])
}

async function chat(config: AiConfig, system: string, user: string): Promise<string> {
  if (!config.apiKey.trim()) {
    throw new Error('请先在设置中填写 AI API Key')
  }
  return invoke<string>('ai_chat', {
    baseUrl: config.baseUrl.trim(),
    apiKey: config.apiKey.trim(),
    model: config.model.trim(),
    system,
    user,
  })
}

const SYSTEM_PROMPT = `你是资深职场写作助手，负责把零散的工作记录整理成结构清晰、语言干练的工作汇报。

必须遵守：
1. 只使用提供的事实，不得虚构数据、人名、时间、成果或项目；
2. 保持 Markdown 结构，标题层级与原文一致；
3. 语言简洁专业，用动宾结构描述结果，删掉"进行了""努力"这类空话；
4. 合并重复内容，按重要性排序，条目之间不要互相矛盾；
5. 若某部分确实没有内容，保留原样或写"本期无相关记录"；
6. 只输出 Markdown 正文，不要任何解释说明，不要用代码块包裹。`

export async function polishReport(config: AiConfig, title: string, markdown: string): Promise<string> {
  const user = `请润色下面这份工作汇报。

要求：保留全部事实与结构，只优化表达；不要新增任何没有依据的内容；输出完整 Markdown。

标题：${title}

---
${markdown}
---`
  const result = await chat(config, SYSTEM_PROMPT, user)
  return result.replace(/^```(?:markdown|md)?\s*\n?/i, '').replace(/\n?```\s*$/, '')
}

export async function testAi(config: AiConfig): Promise<string> {
  const reply = await chat(config, '你是连接测试助手，回答要极简。', '只回复两个字：正常')
  return reply.slice(0, 40)
}
