import dayjs from 'dayjs'

export function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ')
}

/** 本地时间 'YYYY-MM-DD HH:mm' */
export function nowStamp(): string {
  return dayjs().format('YYYY-MM-DD HH:mm')
}

/** 本地日期 'YYYY-MM-DD' */
export function todayDate(): string {
  return dayjs().format('YYYY-MM-DD')
}

/** 指定归属日期的记录时间：今天取当前时刻，其他日期沿用当前时分 */
export function stampForDate(date: string): string {
  if (date === todayDate()) return nowStamp()
  return `${date} ${dayjs().format('HH:mm')}`
}

export function fmtMinutes(minutes?: number | null): string {
  if (!minutes || minutes <= 0) return '—'
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  if (h && m) return `${h} 小时 ${m} 分`
  if (h) return `${h} 小时`
  return `${m} 分钟`
}

export function fmtHours(minutes?: number | null): string {
  if (!minutes || minutes <= 0) return '0'
  const value = minutes / 60
  return Number.isInteger(value) ? String(value) : value.toFixed(1)
}

const WEEKDAY = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

export function weekdayOf(date: string): string {
  return WEEKDAY[dayjs(date).day()]
}

export function fmtDateCn(date: string): string {
  return dayjs(date).format('YYYY 年 M 月 D 日')
}

export function fmtTime(stamp: string): string {
  return dayjs(stamp).format('HH:mm')
}

export function parseTags(raw: string): string[] {
  return raw
    .split(/[,，、\s]+/)
    .map((t) => t.trim())
    .filter(Boolean)
}
