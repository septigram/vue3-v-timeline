// Copyright 2026 STUDIO Septigram
import { describe, expect, it } from 'vitest'
import {
  EC07_MAX,
  EC07_MIN,
  EventTimeline,
  interpretEvents,
  parseRange,
  parseTimeInput,
} from '../../../src/time/parse'
import { formatEventTime } from '../../../src/time/format'
import { TimelineError, type TimelineEvent } from '../../../src/types'

const TOKYO = 'Asia/Tokyo'
const NEW_YORK = 'America/New_York'
const ABSOLUTE = Date.parse('2026-11-28T14:34:59.000Z')

function event(partial: Partial<TimelineEvent> & Pick<TimelineEvent, 'id'>): TimelineEvent {
  return {
    start: ABSOLUTE,
    end: ABSOLUTE,
    granularity: 'second',
    type: 'note',
    ...partial,
  }
}

describe('UT-TIME-01', () => {
  it('数値、Date、絶対文字列、壁時計文字列を解釈し、不正値は parse にする', () => {
    expect(parseTimeInput(ABSOLUTE, TOKYO)).toEqual({ ok: true, ms: ABSOLUTE })
    expect(parseTimeInput(new Date(ABSOLUTE), TOKYO)).toEqual({ ok: true, ms: ABSOLUTE })
    expect(parseTimeInput('2026-11-28T14:34:59Z', TOKYO)).toEqual({ ok: true, ms: ABSOLUTE })
    expect(parseTimeInput('2026-11-28T14:34:59.000Z', TOKYO)).toEqual({ ok: true, ms: ABSOLUTE })
    expect(parseTimeInput('2026-11-28T23:34:59+09:00', TOKYO)).toEqual({ ok: true, ms: ABSOLUTE })
    expect(parseTimeInput('2026-11-28 23:34:59', TOKYO)).toEqual({ ok: true, ms: ABSOLUTE })
    expect(parseTimeInput(Number.NaN, TOKYO)).toEqual({ ok: false, reason: 'parse' })
    expect(parseTimeInput(Number.POSITIVE_INFINITY, TOKYO)).toEqual({ ok: false, reason: 'parse' })
    expect(parseTimeInput(new Date(Number.NaN), TOKYO)).toEqual({ ok: false, reason: 'parse' })
    expect(parseTimeInput('not-a-date', TOKYO)).toEqual({ ok: false, reason: 'parse' })
  })
})

describe('UT-TIME-02', () => {
  it('ニューヨークの存在しない時刻は gap、切戻しは先の絶対時刻を採る', () => {
    expect(parseTimeInput('2026-03-08 02:30', NEW_YORK)).toEqual({ ok: false, reason: 'gap' })
    expect(parseTimeInput('2026-11-01 01:30', NEW_YORK)).toEqual({
      ok: true,
      ms: Date.parse('2026-11-01T05:30:00.000Z'),
    })
  })
})

describe('UT-TIME-03', () => {
  it('タイムゾーン変更では絶対時刻を保ち、配列差し替えで解釈し直し、書式だけが先に変わる', () => {
    const timeline = new EventTimeline(TOKYO)
    timeline.replace([event({ id: 'a', start: '2026-11-28 23:34:59', end: '2026-11-28 23:34:59' })])
    const kept = timeline.valid[0].startMs
    expect(kept).toBe(ABSOLUTE)
    timeline.changeTimeZone('UTC')
    expect(timeline.valid[0].startMs).toBe(kept)
    expect(formatEventTime(kept, 'second', 'UTC')).toBe('2026-11-28 14:34:59')
    expect(formatEventTime(kept, 'second', TOKYO)).toBe('2026-11-28 23:34:59')
    timeline.replace([event({ id: 'a', start: '2026-11-28 23:34:59', end: '2026-11-28 23:34:59' })])
    expect(timeline.valid[0].startMs).toBe(Date.parse('2026-11-28T23:34:59.000Z'))
  })
})

describe('UT-TIME-04', () => {
  it('東京の 2026-11-28T14:34:59Z を粒度どおりに切り捨て、元のミリ秒は変えない', () => {
    const ms = ABSOLUTE
    expect(formatEventTime(ms, 'year', TOKYO)).toBe('2026')
    expect(formatEventTime(ms, 'month', TOKYO)).toBe('2026-11')
    expect(formatEventTime(ms, 'day', TOKYO)).toBe('2026-11-28')
    expect(formatEventTime(ms, 'hour', TOKYO)).toBe('2026-11-28 23')
    expect(formatEventTime(ms, 'minute', TOKYO)).toBe('2026-11-28 23:34')
    expect(formatEventTime(ms, 'second', TOKYO)).toBe('2026-11-28 23:34:59')
    expect(ms).toBe(ABSOLUTE)
  })
})

describe('UT-TIME-05', () => {
  it('EC-07 の両端は受け、その 1 ミリ秒外は range にする', () => {
    expect(parseTimeInput(EC07_MIN, 'UTC')).toEqual({ ok: true, ms: EC07_MIN })
    expect(parseTimeInput(EC07_MAX, 'UTC')).toEqual({ ok: true, ms: EC07_MAX })
    expect(parseTimeInput(EC07_MIN - 1, 'UTC')).toEqual({ ok: false, reason: 'range' })
    expect(parseTimeInput(EC07_MAX + 1, 'UTC')).toEqual({ ok: false, reason: 'range' })
    expect(parseTimeInput('0001-01-01T00:00:00.000Z', 'UTC')).toEqual({ ok: true, ms: EC07_MIN })
    expect(parseTimeInput('9999-12-31T23:59:59.999Z', 'UTC')).toEqual({ ok: true, ms: EC07_MAX })
  })
})

describe('UT-TIME-06', () => {
  it('不正なイベントを理由の優先順で除外し、点と先勝ちの重複を残す', () => {
    const point = event({ id: 'point', start: ABSOLUTE, end: ABSOLUTE })
    const later = event({ id: 'dup', start: ABSOLUTE + 10, end: ABSOLUTE + 10 })
    const result = interpretEvents([
      event({ id: '', granularity: 'week' as TimelineEvent['granularity'] }),
      event({ id: 'g', granularity: 'week' as TimelineEvent['granularity'] }),
      event({ id: 't', type: '' }),
      event({ id: 'p', start: 'bad', end: ABSOLUTE }),
      event({ id: 'gap', start: '2026-03-08 02:30', end: '2026-03-08 02:30' }),
      event({ id: 'range', start: EC07_MIN - 1, end: EC07_MIN - 1 }),
      event({ id: 'order', start: ABSOLUTE + 5, end: ABSOLUTE }),
      event({ id: 'dup', start: ABSOLUTE, end: ABSOLUTE }),
      later,
      point,
    ], NEW_YORK)
    expect(result.invalid.map((item) => item.reason)).toEqual([
      'id',
      'granularity',
      'type',
      'parse',
      'gap',
      'range',
      'order',
      'duplicate-id',
    ])
    expect(result.valid.map((item) => item.event.id)).toEqual(['dup', 'point'])
    expect(result.valid[0].startMs).toBe(ABSOLUTE)
    expect(result.valid[0].endMs).toBe(ABSOLUTE)
    expect(result.valid[0].event).toBe(result.valid[0].event)
    const order = interpretEvents([
      event({ id: 'order', start: ABSOLUTE + 5, end: ABSOLUTE }),
    ], TOKYO)
    expect(order.valid).toHaveLength(0)
    expect(order.invalid[0].reason).toBe('order')
  })
})

describe('UT-TIME-07', () => {
  const NOW = Date.parse('2026-12-03T12:00:00.000Z')
  const DAY_START = Date.parse('2026-12-02T15:00:00.000Z')
  const DAY_END = Date.parse('2026-12-03T15:00:00.000Z')

  function at(id: string, start: TimelineEvent['start'], end: TimelineEvent['end'], granularity: TimelineEvent['granularity']): TimelineEvent {
    return { id, start, end, granularity, type: 'note' }
  }

  function one(item: TimelineEvent, timeZone = TOKYO, now = NOW) {
    const result = interpretEvents([item], timeZone, now)
    expect(result.invalid).toEqual([])
    expect(result.valid).toHaveLength(1)
    return result.valid[0]
  }

  it('null の端を粒度の現在単位へ解決し、入力は書き換えず、単位とタイムゾーンで引き直す', () => {
    expect(one(at('year', null, null, 'year'))).toMatchObject({
      startMs: Date.parse('2025-12-31T15:00:00.000Z'),
      endMs: Date.parse('2026-12-31T15:00:00.000Z'),
    })
    expect(one(at('month', null, null, 'month'))).toMatchObject({
      startMs: Date.parse('2026-11-30T15:00:00.000Z'),
      endMs: Date.parse('2026-12-31T15:00:00.000Z'),
    })
    expect(one(at('day', null, null, 'day'))).toMatchObject({ startMs: DAY_START, endMs: DAY_END })
    expect(one(at('hour', null, null, 'hour'))).toMatchObject({
      startMs: NOW,
      endMs: Date.parse('2026-12-03T13:00:00.000Z'),
    })
    expect(one(at('minute', null, null, 'minute'))).toMatchObject({
      startMs: NOW,
      endMs: Date.parse('2026-12-03T12:01:00.000Z'),
    })
    expect(one(at('second', null, null, 'second'))).toMatchObject({
      startMs: NOW,
      endMs: NOW + 1000,
    })

    const past = one(at('past', Date.parse('2026-12-01T00:00:00.000Z'), null, 'day'))
    expect(past.startMs).toBe(Date.parse('2026-12-01T00:00:00.000Z'))
    expect(past.endMs).toBe(DAY_END)
    expect(one(at('future', Date.parse('2026-12-10T03:00:00.000Z'), null, 'day'))).toMatchObject({
      startMs: Date.parse('2026-12-09T15:00:00.000Z'),
      endMs: Date.parse('2026-12-10T15:00:00.000Z'),
    })
    expect(one(at('now-start', NOW, null, 'day'))).toMatchObject({ startMs: DAY_START, endMs: DAY_END })
    expect(one(at('future-end', null, Date.parse('2026-12-20T03:00:00.000Z'), 'day'))).toMatchObject({
      startMs: DAY_START,
      endMs: Date.parse('2026-12-20T03:00:00.000Z'),
    })
    expect(one(at('past-end', null, Date.parse('2026-11-01T02:30:00.000Z'), 'day'))).toMatchObject({
      startMs: Date.parse('2026-10-31T15:00:00.000Z'),
      endMs: Date.parse('2026-11-01T15:00:00.000Z'),
    })
    expect(one(at('now-end', null, NOW, 'day'))).toMatchObject({ startMs: DAY_START, endMs: DAY_END })

    const open = at('open', null, null, 'day')
    const kept = at('kept', Date.parse('2026-12-01T00:00:00.000Z'), null, 'day')
    const timeline = new EventTimeline(TOKYO)
    timeline.replace([open, kept], NOW)
    expect(open.start).toBeNull()
    expect(open.end).toBeNull()
    expect(kept.start).toBe(Date.parse('2026-12-01T00:00:00.000Z'))
    expect(timeline.valid[0].event).toBe(open)
    expect(timeline.nextWake(NOW)).toBe(DAY_END)

    const rolled = Date.parse('2026-12-03T15:00:00.000Z')
    expect(timeline.refresh(rolled)).toBe(true)
    expect(timeline.valid.find((item) => item.event.id === 'open')).toMatchObject({
      startMs: rolled,
      endMs: Date.parse('2026-12-04T15:00:00.000Z'),
    })
    expect(timeline.valid.find((item) => item.event.id === 'kept')).toMatchObject({
      startMs: Date.parse('2026-12-01T00:00:00.000Z'),
      endMs: Date.parse('2026-12-04T15:00:00.000Z'),
    })
    timeline.changeTimeZone('UTC', rolled)
    expect(timeline.valid.find((item) => item.event.id === 'kept')).toMatchObject({
      startMs: Date.parse('2026-12-01T00:00:00.000Z'),
      endMs: Date.parse('2026-12-04T00:00:00.000Z'),
    })
    expect(timeline.valid.find((item) => item.event.id === 'open')).toMatchObject({
      startMs: Date.parse('2026-12-03T00:00:00.000Z'),
      endMs: Date.parse('2026-12-04T00:00:00.000Z'),
    })

    const far = interpretEvents(
      [at('far', null, null, 'year')],
      'UTC',
      Date.parse('9999-06-01T00:00:00.000Z'),
    )
    expect(far.valid).toEqual([])
    expect(far.invalid.map((item) => item.reason)).toEqual(['range'])

    const missing = { id: 'missing', end: null, granularity: 'day', type: 'note' } as TimelineEvent
    expect(interpretEvents([missing], TOKYO, NOW).invalid[0].reason).toBe('parse')
    expect(interpretEvents([at('blank', '', null, 'day')], TOKYO, NOW).invalid[0].reason).toBe('parse')
    expect(interpretEvents([at('bad', 'bad', null, 'day')], TOKYO, NOW).invalid[0].reason).toBe('parse')
    expect(interpretEvents(
      [at('gap', '2026-03-08 02:30', null, 'day')],
      NEW_YORK,
      NOW,
    ).invalid[0].reason).toBe('gap')

    expect(() => parseRange(null as unknown as number, NOW, 'UTC')).toThrow(TimelineError)
    try {
      parseRange(null as unknown as number, NOW, 'UTC')
    } catch (error) {
      expect(error).toBeInstanceOf(TimelineError)
      expect((error as TimelineError).code).toBe('parse')
    }
  })
})
