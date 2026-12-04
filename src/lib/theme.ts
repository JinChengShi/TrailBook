export type Theme = 'light' | 'dark'

/** 底色档位：深浅各三档，一一对应（纸↔炭、素↔石、绿↔墨） */
export type Base = 'paper' | 'plain' | 'green'

const THEME_KEY = 'trailbook.theme'
const BASE_KEY = 'trailbook.base'

/** 深色下对应的 data-base 值 */
const DARK_BASE: Record<Base, string> = {
  paper: 'charcoal',
  plain: 'graphite',
  green: 'moss',
}

export function getTheme(): Theme {
  return localStorage.getItem(THEME_KEY) === 'light' ? 'light' : 'dark'
}

export function getBase(): Base {
  const value = localStorage.getItem(BASE_KEY)
  return value === 'paper' || value === 'green' ? value : 'plain'
}

/** 设置主题属性，并同步把当前档位映射到该主题对应的一档 */
export function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme
  applyBase(getBase())
}

export function applyBase(base: Base) {
  const dark = document.documentElement.dataset.theme === 'dark'
  document.documentElement.dataset.base = dark ? DARK_BASE[base] : base
}

export function setTheme(theme: Theme) {
  localStorage.setItem(THEME_KEY, theme)
  applyTheme(theme)
}

export function setBase(base: Base) {
  localStorage.setItem(BASE_KEY, base)
  applyBase(base)
}
