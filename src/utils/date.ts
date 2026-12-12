/**
 * 使用用户本地时区生成 YYYY-MM-DD 日期字符串，
 * 避免使用 toISOString()（UTC 时区）在凌晨产生日期偏移。
 */
export function getLocalDateString(date: Date = new Date()): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

/** 获取 N 天前的本地日期字符串（YYYY-MM-DD） */
export function getDateDaysAgo(daysAgo: number): string {
  const target = new Date()
  target.setDate(target.getDate() - daysAgo)
  return getLocalDateString(target)
}

/** 将 YYYY-MM-DD 格式化为简短的 MM/DD，便于图表横轴展示 */
export function formatShortDate(dateStr: string): string {
  const parts = dateStr.split('-')
  if (parts.length !== 3) {
    return dateStr
  }
  return `${parts[1]}/${parts[2]}`
}

/** 在本地时区下对 YYYY-MM-DD 字符串增减天数 */
export function shiftDateString(dateStr: string, offsetDays: number): string {
  const parts = dateStr.split('-').map(Number)
  if (parts.length !== 3 || parts.some(Number.isNaN)) {
    return getLocalDateString()
  }
  const [year, month, day] = parts
  const shifted = new Date(year, month - 1, day + offsetDays)
  return getLocalDateString(shifted)
}

/** 获取包含今天在内的最近 N 天日期列表（按时间从早到晚排列） */
export function getLastNDates(days: number): string[] {
  const result: string[] = []
  for (let i = days - 1; i >= 0; i--) {
    result.push(getDateDaysAgo(i))
  }
  return result
}
