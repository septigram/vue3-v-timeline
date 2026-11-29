// Copyright 2026 STUDIO Septigram
import type { Direction, ScaleUnit } from '../types'
import { yToTime, type TimeRange } from '../layout/axis'
import { clampRange } from '../interaction/panZoom'
import dayjs from './dayjs'

export interface ScaleSelection {
  unit: ScaleUnit
  yearStep: number
}

export interface ScaleView {
  range: TimeRange | null
  selection: ScaleSelection | null
  showRangeUsed: boolean
  initialized: boolean
}

export const SCALE_OPTIONS: readonly { unit: ScaleUnit; label: string }[] = [
  { unit: 'century', label: '100年' },
  { unit: 'decade', label: '10年' },
  { unit: 'year', label: '1年' },
  { unit: 'month3', label: '3カ月' },
  { unit: 'month', label: '年月' },
  { unit: 'week', label: '年週' },
  { unit: 'day', label: '年月日' },
  { unit: 'hour3', label: '3時間' },
  { unit: 'hour', label: '時' },
  { unit: 'minute', label: '分' },
  { unit: 'second', label: '秒' },
]

const FINE_UNITS: readonly ScaleUnit[] = [
  'second',
  'minute',
  'hour',
  'hour3',
  'day',
  'week',
  'month',
  'month3',
  'year',
  'decade',
]

export function tickBudget(axisHeight: number): number {
  return Math.max(1, Math.floor(axisHeight / 48))
}

export function selectionSpanCount(axisHeight: number): number {
  return Math.max(2, Math.floor(axisHeight / 64))
}

export function createScaleView(): ScaleView {
  return { range: null, selection: null, showRangeUsed: false, initialized: false }
}

export function selectScale(
  startMs: number,
  endMs: number,
  axisHeight: number,
  timeZone: string,
): ScaleSelection | null {
  if (axisHeight <= 0 || !(startMs < endMs)) return null
  const limit = tickBudget(axisHeight)
  for (const unit of FINE_UNITS) {
    const step = unit === 'decade' ? 10 : 1
    if (countBoundaries(startMs, endMs, unit, timeZone, step, limit) <= limit) {
      return { unit, yearStep: step }
    }
  }
  for (const multiplier of series125()) {
    const yearStep = 100 * multiplier
    if (countBoundaries(startMs, endMs, 'century', timeZone, yearStep, limit) <= limit) {
      return { unit: 'century', yearStep }
    }
  }
  return { unit: 'century', yearStep: 100 * 1_000_000_000 }
}

export function rangeForSelection(
  centerMs: number,
  unit: ScaleUnit,
  count: number,
  timeZone: string,
): TimeRange {
  const yearStep = unit === 'century' ? 100 : unit === 'decade' ? 10 : 1
  const past = Math.ceil((count - 1) / 2)
  const future = count - past
  let startMs = addUnit(centerMs, unit, -past, timeZone, yearStep)
  let endMs = addUnit(centerMs, unit, future, timeZone, yearStep)
  if (!(startMs < endMs)) endMs = startMs + 1
  let guard = 0
  while (boundaryCount(startMs, endMs) < count && guard < 10000) {
    const next = addUnit(endMs, unit, 1, timeZone, yearStep)
    if (!(next > endMs) || !(startMs < centerMs && centerMs < next)) break
    endMs = next
    guard += 1
  }
  guard = 0
  while (boundaryCount(startMs, endMs) !== count && guard < 10000) {
    const next = addUnit(startMs, unit, 1, timeZone, yearStep)
    if (!(next > startMs) || !(next < centerMs && centerMs < endMs)) break
    const before = boundaryCount(startMs, endMs)
    startMs = next
    const after = boundaryCount(startMs, endMs)
    guard += 1
    if (after === count) break
    if (after > before && before > count) break
    if (after === before) break
  }
  return { startMs, endMs }

  function boundaryCount(start: number, end: number): number {
    return countBoundaries(start, end, unit, timeZone, yearStep, count + 1000)
  }
}

export function listBoundaries(
  startMs: number,
  endMs: number,
  unit: ScaleUnit,
  timeZone: string,
  yearStep: number,
): number[] {
  return collectBoundaries(startMs, endMs, unit, timeZone, yearStep, Number.POSITIVE_INFINITY)
}

export function viewOnHeight(
  view: ScaleView,
  axisHeight: number,
  now: number,
  timeZone: string,
): ScaleView {
  if (axisHeight <= 0) return { ...view, selection: null }
  if (!view.showRangeUsed && !view.initialized) {
    const raw = rangeForSelection(now, 'day', selectionSpanCount(axisHeight), timeZone)
    const range = clampRange(raw.startMs, raw.endMs)
    return {
      range,
      selection: selectScale(range.startMs, range.endMs, axisHeight, timeZone),
      showRangeUsed: false,
      initialized: true,
    }
  }
  if (!view.range) return { ...view, selection: null }
  return {
    ...view,
    selection: selectScale(view.range.startMs, view.range.endMs, axisHeight, timeZone),
  }
}

export function viewOnShowRange(
  view: ScaleView,
  range: TimeRange,
  axisHeight: number,
  timeZone: string,
): ScaleView {
  return {
    range,
    selection: axisHeight > 0 ? selectScale(range.startMs, range.endMs, axisHeight, timeZone) : null,
    showRangeUsed: true,
    initialized: true,
  }
}

export function viewOnSelect(
  view: ScaleView,
  unit: ScaleUnit,
  axisHeight: number,
  timeZone: string,
  direction: Direction,
): ScaleView {
  if (!view.range || axisHeight <= 0) return view
  const center = yToTime(axisHeight / 2, view.range, axisHeight, direction)
  const raw = rangeForSelection(center, unit, selectionSpanCount(axisHeight), timeZone)
  const range = clampRange(raw.startMs, raw.endMs)
  return {
    ...view,
    range,
    selection: selectScale(range.startMs, range.endMs, axisHeight, timeZone),
    initialized: true,
  }
}

function countBoundaries(
  startMs: number,
  endMs: number,
  unit: ScaleUnit,
  timeZone: string,
  yearStep: number,
  limit: number,
): number {
  if (endMs - startMs >= maxBoundaryGap(unit, yearStep) * (limit + 1)) return limit + 1
  return collectBoundaries(startMs, endMs, unit, timeZone, yearStep, limit + 1).length
}

function maxBoundaryGap(unit: ScaleUnit, yearStep: number): number {
  const day = 24 * 60 * 60 * 1000
  switch (unit) {
    case 'second':
      return 1000
    case 'minute':
      return 60_000
    case 'hour':
      return 3_600_000
    case 'hour3':
      return 4 * 3_600_000
    case 'day':
      return 25 * 3_600_000
    case 'week':
      return 8 * day
    case 'month':
      return 32 * day
    case 'month3':
      return 96 * day
    case 'year':
      return 367 * day
    case 'decade':
      return 10 * 367 * day
    case 'century':
      return yearStep * 367 * day
  }
}

function collectBoundaries(
  startMs: number,
  endMs: number,
  unit: ScaleUnit,
  timeZone: string,
  yearStep: number,
  limit: number,
): number[] {
  const found: number[] = []
  let cursor = startOfUnit(startMs, unit, timeZone, yearStep)
  if (cursor < startMs) cursor = addUnit(cursor, unit, 1, timeZone, yearStep)
  let guard = 0
  while (cursor <= endMs && found.length < limit && guard < 1_000_000) {
    found.push(cursor)
    const next = addUnit(cursor, unit, 1, timeZone, yearStep)
    if (!(next > cursor)) break
    cursor = next
    guard += 1
  }
  return found
}

function startOfUnit(ms: number, unit: ScaleUnit, timeZone: string, yearStep: number): number {
  const zoned = dayjs(ms).tz(timeZone)
  switch (unit) {
    case 'second':
      return zoned.startOf('second').valueOf()
    case 'minute':
      return zoned.startOf('minute').valueOf()
    case 'hour':
      return zoned.startOf('hour').valueOf()
    case 'hour3':
      return wallClock(zoned.year(), zoned.month() + 1, zoned.date(), zoned.hour() - (zoned.hour() % 3), timeZone)
    case 'day':
      return zoned.startOf('day').valueOf()
    case 'week':
      return zoned.startOf('isoWeek').valueOf()
    case 'month':
      return zoned.startOf('month').valueOf()
    case 'month3':
      return quarterStart(zoned.year(), zoned.month() - (zoned.month() % 3), timeZone)
    case 'year':
      return zoned.startOf('year').valueOf()
    case 'decade':
      return zonedYear(Math.floor(zoned.year() / 10) * 10, timeZone)
    case 'century':
      return zonedYear(Math.floor(zoned.year() / yearStep) * yearStep, timeZone)
  }
}

function addUnit(ms: number, unit: ScaleUnit, amount: number, timeZone: string, yearStep: number): number {
  const zoned = dayjs(ms).tz(timeZone)
  switch (unit) {
    case 'second':
      return zoned.add(amount, 'second').valueOf()
    case 'minute':
      return zoned.add(amount, 'minute').valueOf()
    case 'hour':
      return zoned.add(amount, 'hour').valueOf()
    case 'hour3':
      return addHour3(ms, amount, timeZone)
    case 'day':
      return zoned.add(amount, 'day').valueOf()
    case 'week':
      return zoned.add(amount, 'week').valueOf()
    case 'month':
      return zoned.add(amount, 'month').valueOf()
    case 'month3':
      return addMonth3(ms, amount, timeZone)
    case 'year':
      return zoned.add(amount, 'year').valueOf()
    case 'decade':
      return zoned.add(amount * 10, 'year').valueOf()
    case 'century':
      return zoned.add(amount * yearStep, 'year').valueOf()
  }
}

function zonedYear(year: number, timeZone: string): number {
  const text = `${String(year).padStart(4, '0')}-01-01 00:00:00.000`
  return dayjs.tz(text, timeZone).valueOf()
}

function addHour3(ms: number, amount: number, timeZone: string): number {
  const zoned = dayjs(ms).tz(timeZone)
  const total = zoned.hour() - (zoned.hour() % 3) + amount * 3
  const shifted = shiftCivilDate(zoned.year(), zoned.month(), zoned.date(), Math.floor(total / 24))
  return wallClock(shifted.year, shifted.month, shifted.day, modulo(total, 24), timeZone)
}

function addMonth3(ms: number, amount: number, timeZone: string): number {
  const zoned = dayjs(ms).tz(timeZone)
  const total = zoned.month() - (zoned.month() % 3) + amount * 3
  return quarterStart(zoned.year() + Math.floor(total / 12), modulo(total, 12), timeZone)
}

function quarterStart(year: number, monthIndex: number, timeZone: string): number {
  const shifted = shiftCivilDate(year, monthIndex, 1, 0)
  return wallClock(shifted.year, shifted.month, shifted.day, 0, timeZone)
}

function wallClock(year: number, month: number, day: number, hour: number, timeZone: string): number {
  const text = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')} ${String(hour).padStart(2, '0')}:00:00.000`
  return dayjs.tz(text, timeZone).valueOf()
}

function shiftCivilDate(year: number, monthIndex: number, day: number, dayDelta: number): { year: number; month: number; day: number } {
  const date = new Date(0)
  date.setUTCFullYear(year, monthIndex, day + dayDelta)
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate() }
}

function modulo(value: number, divisor: number): number {
  return ((value % divisor) + divisor) % divisor
}

function series125(): number[] {
  const values: number[] = []
  let base = 1
  while (base <= 1_000_000_000) {
    values.push(base, base * 2, base * 5)
    base *= 10
  }
  return values
}
