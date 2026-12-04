import { useState } from 'react'
import { getBase, getTheme, setBase as setAppBase, setTheme as setAppTheme, type Base, type Theme } from '../lib/theme'
import { cn } from '../lib/utils'
import { PageHeader } from '../components/ui'

/** 底色三档：深浅各自一套实际色值，切换明暗时档位一一对应 */
const BASE_ITEMS: Array<{
  value: Base
  label: string
  hint: string
  light: [string, string]
  dark: [string, string]
}> = [
  { value: 'paper', label: '纸', hint: '暖中性', light: ['#f2f0ed', '#fcfbf9'], dark: ['#15110d', '#211b17'] },
  { value: 'plain', label: '素', hint: '中性 · 默认', light: ['#f0f1f2', '#fbfcfd'], dark: ['#0c121b', '#161d28'] },
  { value: 'green', label: '绿', hint: '护眼豆沙绿', light: ['#e3ece5', '#f1f7f2'], dark: ['#0a140d', '#132017'] },
]

export default function Appearance() {
  const [theme, setTheme] = useState<Theme>(getTheme())
  const [base, setBase] = useState<Base>(getBase())

  return (
    <div className="fade-in mx-auto w-full max-w-[860px]">
      <PageHeader title="外观" subtitle="只影响界面显示，不改变记录内容。" />

      <section className="card p-4">
        <h2 className="text-heading font-semibold text-ink">明暗</h2>
        <div className="mt-3 grid grid-cols-2 gap-3">
          {(['light', 'dark'] as Theme[]).map((item) => (
            <button
              key={item}
              onClick={() => {
                setAppTheme(item)
                setTheme(item)
              }}
              className={cn(
                'flex items-center gap-3 rounded-[10px] border px-4 py-3 text-left transition-colors',
                theme === item
                  ? 'border-accent bg-subtle'
                  : 'border-line hover:border-line-strong hover:bg-subtle',
              )}
            >
              <span
                className="h-9 w-9 shrink-0 rounded-[6px] border border-line-strong"
                style={{ background: item === 'light' ? '#f0f1f2' : '#15110d' }}
              />
              <span className="min-w-0">
                <span className="block text-body font-medium text-ink">
                  {item === 'light' ? '浅色' : '深色'}
                </span>
                <span className="mt-1 block text-micro text-ink-3">
                  {item === 'light' ? '中性底，适合白天' : '低亮度，夜里不刺眼'}
                </span>
              </span>
            </button>
          ))}
        </div>

        <div className="mt-4 border-t border-line pt-4">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <span className="text-meta font-medium text-ink">底色</span>
            <span className="text-micro text-ink-3">
              {theme === 'dark' ? '当前为 炭 / 石 / 墨' : '深色下自动对应 炭 / 石 / 墨'}
            </span>
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2">
            {BASE_ITEMS.map((item) => (
              <button
                key={item.value}
                onClick={() => {
                  setAppBase(item.value)
                  setBase(item.value)
                }}
                className={cn(
                  'flex items-center gap-3 rounded-[8px] border px-3 py-2 text-left transition-colors',
                  base === item.value
                    ? 'border-accent bg-subtle'
                    : 'border-line hover:border-line-strong hover:bg-subtle',
                )}
              >
                <span
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[5px] border border-line-strong"
                  style={{ background: (theme === 'dark' ? item.dark : item.light)[0] }}
                >
                  <span
                    className="h-2.5 w-2.5 rounded-[1px] border border-line"
                    style={{ background: (theme === 'dark' ? item.dark : item.light)[1] }}
                  />
                </span>
                <span className="min-w-0">
                  <span className="block text-meta font-medium text-ink">{item.label}</span>
                  <span className="block truncate text-micro text-ink-3">{item.hint}</span>
                </span>
              </button>
            ))}
          </div>
        </div>
      </section>
    </div>
  )
}
