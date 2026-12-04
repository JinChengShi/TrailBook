import type { ComponentType } from 'react'
import { NavLink } from 'react-router-dom'
import { cn } from '../lib/utils'
import {
  IconChart,
  IconFile,
  IconFolder,
  IconList,
  IconPalette,
  IconPen,
  IconSliders,
  IconTemplate,
  type IconProps,
} from './icons'

const NAV: Array<{ to: string; label: string; en: string; end?: boolean; Icon: ComponentType<IconProps> }> = [
  { to: '/', label: '今日', en: 'Today', end: true, Icon: IconPen },
  { to: '/timeline', label: '时间线', en: 'Trail', Icon: IconList },
  { to: '/stats', label: '统计', en: 'Figures', Icon: IconChart },
  { to: '/reports', label: '报告', en: 'Reports', Icon: IconFile },
  { to: '/projects', label: '项目', en: 'Projects', Icon: IconFolder },
  { to: '/appearance', label: '外观', en: 'Appearance', Icon: IconPalette },
  { to: '/templates', label: '模板', en: 'Templates', Icon: IconTemplate },
  { to: '/settings', label: '设置', en: 'Settings', Icon: IconSliders },
]

export default function Sidebar() {
  return (
    <aside className="flex h-screen flex-col border-r border-line bg-sidebar px-3 py-5">
      <div className="mb-4 flex items-center gap-3 border-b border-line px-2 pb-5">
        <div className="seal">迹</div>
        <div className="leading-tight">
          <div className="text-heading font-semibold tracking-[0.08em] text-ink">迹本</div>
          <div className="mt-1 text-tiny tracking-[0.2em] text-ink-3">TRAILBOOK</div>
        </div>
      </div>

      <nav className="flex flex-col gap-1">
        {NAV.map(({ to, label, en, end, Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) => cn('nav-link', isActive && 'active')}
          >
            <Icon size={15} />
            <span>{label}</span>
            <span className="en">{en}</span>
          </NavLink>
        ))}
      </nav>

      <div className="mt-auto border-t border-line px-2 pt-4 text-tiny leading-5 text-ink-3">
        <div className="tabnum">本地存储 · 不上传</div>
        <div className="tabnum opacity-60">v0.1.0</div>
      </div>
    </aside>
  )
}
