// Copyright 2026 STUDIO Septigram
import { describe, expect, it } from 'vitest'
import dayjs from '../../../src/time/dayjs'
import { formatTick } from '../../../src/time/format'
import {
  SCALE_OPTIONS,
  createScaleView,
  listBoundaries,
  rangeForSelection,
  selectScale,
  selectionSpanCount,
  viewOnHeight,
  viewOnShowRange,
} from '../../../src/time/scale'
import type { ScaleUnit } from '../../../src/types'

const TOKYO = 'Asia/Tokyo'
const UNITS: ScaleUnit[] = [
  'second', 'minute', 'hour', 'hour3', 'day', 'week', 'month', 'month3', 'year', 'decade', 'century',
]

describe('UT-SCALE-01', () => {
  it('細かい順に収まる単位を選び、100年を超える選択肢は作らない', () => {
    const start = Date.parse('2026-06-15T03:00:00.000Z')
    expect(selectScale(start, start + 3_000, 480, TOKYO)?.unit).toBe('second')
    expect(selectScale(start, start + 2 * 60 * 60 * 1000, 480, TOKYO)?.unit).toBe('hour')
    const century = selectScale(Date.parse('1000-01-01T00:00:00.000Z'), Date.parse('4000-01-01T00:00:00.000Z'), 48, 'UTC')
    expect(century).toEqual({ unit: 'century', yearStep: 5_000 })
    expect(SCALE_OPTIONS.map((option) => option.unit)).toEqual([
      'century', 'decade', 'year', 'month3', 'month', 'week', 'day', 'hour3', 'hour', 'minute', 'second',
    ])
    const dayStart = dayjs.tz('2026-06-15 00:00:00', TOKYO).valueOf()
    const evening = dayjs.tz('2026-06-15 20:00:00', TOKYO).valueOf()
    expect(selectScale(dayStart, evening, 480, TOKYO)?.unit).toBe('hour3')
    const quarters = dayjs.tz('2026-01-01 00:00:00', TOKYO).valueOf()
    const later = dayjs.tz('2027-07-01 00:00:00', TOKYO).valueOf()
    expect(selectScale(quarters, later, 480, TOKYO)?.unit).toBe('month3')
    expect(SCALE_OPTIONS.some((option) => option.label.includes('1000'))).toBe(false)
  })
})

describe('UT-SCALE-02', () => {
  it('高さとセレクト後の再選択、showRange 後のリサイズを仕様どおりにする', () => {
    const center = Date.parse('2026-06-15T12:00:00.000Z')
    expect(selectScale(center, center + 86_400_000, 0, TOKYO)).toBeNull()
    for (const unit of UNITS) {
      for (const height of [192, 256, 480, 800]) {
        const range = rangeForSelection(center, unit, selectionSpanCount(height), TOKYO)
        expect(selectScale(range.startMs, range.endMs, height, TOKYO)?.unit).toBe(unit)
      }
    }
    const coarse = rangeForSelection(center, 'minute', selectionSpanCount(191), TOKYO)
    const selected = selectScale(coarse.startMs, coarse.endMs, 191, TOKYO)
    expect(UNITS.indexOf(selected?.unit ?? 'century')).toBeGreaterThanOrEqual(UNITS.indexOf('minute'))
    const shown = viewOnShowRange(createScaleView(), { startMs: center, endMs: center + 86_400_000 }, 400, TOKYO)
    const resized = viewOnHeight(shown, 800, Date.parse('2030-01-01T00:00:00.000Z'), TOKYO)
    expect(resized.range).toEqual(shown.range)
  })
})

describe('UT-SCALE-03', () => {
  it('週ラベルは月曜の日付、日ラベルは暦日になる', () => {
    const monday = dayjs.tz('2026-12-28 00:00:00', TOKYO).valueOf()
    const newYear = dayjs.tz('2027-01-01 00:00:00', TOKYO).valueOf()
    expect(formatTick(monday, 'week', TOKYO)).toBe('2026-12-28')
    expect(formatTick(newYear, 'day', TOKYO)).toBe('2027-01-01')
    const previous = dayjs.tz('2026-11-28 23:59:50', TOKYO).valueOf()
    const next = dayjs.tz('2026-11-29 00:00:10', TOKYO).valueOf()
    expect(formatTick(next, 'second', TOKYO, previous)).toBe('11-29 00:00:10')
    expect(formatTick(previous, 'second', TOKYO)).toBe('23:59:50')
    const three = dayjs.tz('2026-06-15 15:00:00', TOKYO).valueOf()
    expect(formatTick(three, 'hour3', TOKYO)).toBe('06-15 15:00')
    const april = dayjs.tz('2026-04-01 00:00:00', TOKYO).valueOf()
    expect(formatTick(april, 'month3', TOKYO)).toBe('2026-04')
    const hours = listBoundaries(
      dayjs.tz('2026-06-15 00:00:00', TOKYO).valueOf(),
      dayjs.tz('2026-06-16 00:00:00', TOKYO).valueOf(),
      'hour3',
      TOKYO,
      1,
    )
      .map((ms) => dayjs(ms).tz(TOKYO).format('HH'))
    expect(hours).toEqual(['00', '03', '06', '09', '12', '15', '18', '21', '00'])
    const months = listBoundaries(
      dayjs.tz('2026-01-01 00:00:00', TOKYO).valueOf(),
      dayjs.tz('2027-01-01 00:00:00', TOKYO).valueOf(),
      'month3',
      TOKYO,
      1,
    ).map((ms) => dayjs(ms).tz(TOKYO).format('YYYY-MM'))
    expect(months).toEqual(['2026-01', '2026-04', '2026-07', '2026-10', '2027-01'])
    const spring = dayjs.tz('2026-03-08 04:30:00', 'America/New_York').valueOf()
    const nextSpring = listBoundaries(spring, spring + 12 * 3_600_000, 'hour3', 'America/New_York', 1)
      .map((ms) => new Intl.DateTimeFormat('en-US', {
        timeZone: 'America/New_York', hour: '2-digit', hourCycle: 'h23',
      }).format(ms))
    expect(nextSpring).toEqual(['06', '09', '12', '15'])
  })
})
