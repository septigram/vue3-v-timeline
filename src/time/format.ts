// Copyright 2026 STUDIO Septigram
import type { Granularity, ScaleUnit } from '../types'
import dayjs from './dayjs'

export function formatEventTime(ms: number, granularity: Granularity, timeZone: string): string {
  const zoned = dayjs(ms).tz(timeZone).startOf(granularity)
  switch (granularity) {
    case 'year':
      return zoned.format('YYYY')
    case 'month':
      return zoned.format('YYYY-MM')
    case 'day':
      return zoned.format('YYYY-MM-DD')
    case 'hour':
      return zoned.format('YYYY-MM-DD HH')
    case 'minute':
      return zoned.format('YYYY-MM-DD HH:mm')
    case 'second':
      return zoned.format('YYYY-MM-DD HH:mm:ss')
  }
}

export function formatTick(
  ms: number,
  unit: ScaleUnit,
  timeZone: string,
  previousMs?: number,
): string {
  const zoned = dayjs(ms).tz(timeZone)
  if (unit === 'second' || unit === 'minute') {
    const crossed = previousMs != null && !zoned.isSame(dayjs(previousMs).tz(timeZone), 'day')
    if (unit === 'second') return zoned.format(crossed ? 'MM-DD HH:mm:ss' : 'HH:mm:ss')
    return zoned.format(crossed ? 'MM-DD HH:mm' : 'HH:mm')
  }
  switch (unit) {
    case 'hour':
    case 'hour3':
      return zoned.format('MM-DD HH:00')
    case 'day':
      return zoned.format('YYYY-MM-DD')
    case 'week':
      return zoned.startOf('isoWeek').format('YYYY-MM-DD')
    case 'month':
    case 'month3':
      return zoned.format('YYYY-MM')
    case 'year':
    case 'decade':
    case 'century':
      return zoned.format('YYYY')
  }
}
