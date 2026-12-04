import dayjs, { type Dayjs } from 'dayjs'
import isoWeek from 'dayjs/plugin/isoWeek'
import quarterOfYear from 'dayjs/plugin/quarterOfYear'
import type { PeriodKind } from '../types'

dayjs.extend(isoWeek)
dayjs.extend(quarterOfYear)

export const PERIOD_KINDS: PeriodKind[] = ['daily', 'weekly', 'monthly', 'quarterly', 'yearly']

export const PERIOD_LABEL: Record<PeriodKind, string> = {
  daily: '日报',
  weekly: '周报',
  monthly: '月报',
  quarterly: '季报',
  yearly: '年报',
}

export interface Period {
  kind: PeriodKind
  /** 起始日期（含）YYYY-MM-DD */
  start: string
  /** 结束日期（含）YYYY-MM-DD */
  end: string
  /** 查询下界 'YYYY-MM-DD 00:00' */
  startAt: string
  /** 查询上界（不含）'YYYY-MM-DD' */
  endAt: string
  /** 报告标题用，如「2026 年第 49 周 工作周报」 */
  title: string
  /** 区间描述，如「12 月 1 日 — 12 月 7 日」 */
  rangeLabel: string
}

const QUARTER_CN = ['一', '二', '三', '四']

function md(d: Dayjs): string {
  return d.format('M 月 D 日')
}

export function buildPeriod(kind: PeriodKind, anchor?: string | Dayjs): Period {
  const base: Dayjs = anchor ? dayjs(anchor) : dayjs()
  let start: Dayjs
  let end: Dayjs
  let title: string
  let rangeLabel: string

  switch (kind) {
    case 'daily': {
      start = base.startOf('day')
      end = base.endOf('day')
      title = `${base.format('YYYY 年 M 月 D 日')} 工作日报`
      rangeLabel = `${base.format('YYYY 年 M 月 D 日')} ${['周日', '周一', '周二', '周三', '周四', '周五', '周六'][base.day()]}`
      break
    }
    case 'weekly': {
      start = base.startOf('isoWeek')
      end = base.endOf('isoWeek')
      title = `${base.format('YYYY')} 年第 ${base.isoWeek()} 周 工作周报`
      rangeLabel = `${md(start)} — ${md(end)}`
      break
    }
    case 'monthly': {
      start = base.startOf('month')
      end = base.endOf('month')
      title = `${base.format('YYYY 年 M 月')} 工作月报`
      rangeLabel = `${md(start)} — ${md(end)}`
      break
    }
    case 'quarterly': {
      start = base.startOf('quarter')
      end = base.endOf('quarter')
      title = `${base.format('YYYY')} 年第${QUARTER_CN[base.quarter() - 1]}季度 工作季报`
      rangeLabel = `${md(start)} — ${md(end)}`
      break
    }
    case 'yearly':
    default: {
      start = base.startOf('year')
      end = base.endOf('year')
      title = `${base.format('YYYY')} 年度 工作报告`
      rangeLabel = `${md(start)} — ${md(end)}`
      break
    }
  }

  return {
    kind,
    start: start.format('YYYY-MM-DD'),
    end: end.format('YYYY-MM-DD'),
    startAt: start.format('YYYY-MM-DD 00:00'),
    endAt: end.add(1, 'day').format('YYYY-MM-DD'),
    title,
    rangeLabel,
  }
}

export function currentPeriodRange(kind: PeriodKind): { start: string; end: string } {
  const p = buildPeriod(kind)
  return { start: p.start, end: p.end }
}

/** 时间线筛选用的快捷区间 */
export function presetRange(preset: 'today' | 'week' | 'month' | 'quarter' | 'year' | 'all'): {
  start?: string
  end?: string
} {
  if (preset === 'all') return {}
  const map = { today: 'daily', week: 'weekly', month: 'monthly', quarter: 'quarterly', year: 'yearly' } as const
  const p = buildPeriod(map[preset])
  return { start: p.startAt, end: p.endAt }
}
