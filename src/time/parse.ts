// Copyright 2026 STUDIO Septigram
import {
  TimelineError,
  type InvalidReason,
  type TimelineEvent,
  type TimelineInvalid,
  type TimeInput,
} from '../types'
import dayjs from './dayjs'

export const EC07_MIN = Date.parse('0001-01-01T00:00:00.000Z')
export const EC07_MAX = Date.parse('9999-12-31T23:59:59.999Z')

const GRANULARITIES = new Set(['year', 'month', 'day', 'hour', 'minute', 'second'])
const OFFSETS_MINUTES = [-120, -90, -60, -30, 0, 30, 60, 90, 120]
const TIME_RE =
  /^(\d{4})(?:-(\d{2})(?:-(\d{2})(?:[T ](\d{2})(?::(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?)?)?)?)?(?:(Z)|([+-]\d{2}(?::?\d{2})?))?$/i

export type TimeFailure = 'parse' | 'gap' | 'range'

export type TimeParseResult =
  | { ok: true; ms: number }
  | { ok: false; reason: TimeFailure }

export interface ValidEvent {
  event: TimelineEvent
  index: number
  startMs: number
  endMs: number
}

export interface InterpretResult {
  valid: ValidEvent[]
  invalid: TimelineInvalid[]
}

interface Parts {
  year: number
  month: number
  day: number
  hour: number
  minute: number
  second: number
  millisecond: number
}

export function parseTimeInput(input: TimeInput, timeZone: string): TimeParseResult {
  if (typeof input === 'number') {
    if (!Number.isFinite(input)) return { ok: false, reason: 'parse' }
    return inRange(input)
  }
  if (input instanceof Date) {
    const ms = input.getTime()
    if (!Number.isFinite(ms)) return { ok: false, reason: 'parse' }
    return inRange(ms)
  }
  if (typeof input !== 'string') return { ok: false, reason: 'parse' }
  const match = TIME_RE.exec(input.trim())
  if (!match) return { ok: false, reason: 'parse' }
  const parts = partsFrom(match)
  if (!parts || !calendarOk(parts)) return { ok: false, reason: 'parse' }
  if (match[8] || match[9]) {
    const offset = match[8] ? 0 : offsetMinutes(match[9])
    if (offset == null) return { ok: false, reason: 'parse' }
    return inRange(utcMillis(parts) - offset * 60_000)
  }
  return resolveWall(parts, timeZone)
}

export function parseRange(start: TimeInput, end: TimeInput, timeZone: string): { startMs: number; endMs: number } {
  const left = parseTimeInput(start, timeZone)
  const right = parseTimeInput(end, timeZone)
  for (const reason of ['parse', 'gap', 'range'] as const) {
    if ((!left.ok && left.reason === reason) || (!right.ok && right.reason === reason)) {
      throw new TimelineError(reason)
    }
  }
  if (!left.ok || !right.ok) throw new TimelineError('parse')
  if (left.ms === right.ms) throw new TimelineError('empty')
  if (right.ms < left.ms) throw new TimelineError('order')
  return { startMs: left.ms, endMs: right.ms }
}

export function canonicalTimeZone(timeZone: string): string {
  try {
    const canonical = new Intl.DateTimeFormat('en-US', { timeZone }).resolvedOptions().timeZone
    if (!canonical) throw new TimelineError('timezone')
    return canonical
  } catch (error) {
    if (error instanceof TimelineError) throw error
    throw new TimelineError('timezone')
  }
}

export function interpretEvents(events: readonly TimelineEvent[], timeZone: string): InterpretResult {
  const valid: ValidEvent[] = []
  const invalid: TimelineInvalid[] = []
  const seen = new Set<string>()
  events.forEach((event, index) => {
    const reason = validate(event, timeZone, seen)
    if (reason) {
      invalid.push({
        index,
        id: typeof event?.id === 'string' ? event.id : undefined,
        reason,
      })
      return
    }
    const start = parseTimeInput(event.start, timeZone)
    const end = parseTimeInput(event.end, timeZone)
    if (!start.ok || !end.ok) return
    seen.add(event.id)
    valid.push({ event, index, startMs: start.ms, endMs: end.ms })
  })
  return { valid, invalid }
}

/**
 * タイムゾーン変更では絶対時刻を保持する。配列の差し替え時だけ解釈し直す。
 */
export class EventTimeline {
  timeZone: string
  private snapshot: InterpretResult = { valid: [], invalid: [] }

  constructor(timeZone: string) {
    this.timeZone = timeZone
  }

  replace(events: readonly TimelineEvent[]): TimelineInvalid[] {
    this.snapshot = interpretEvents(events, this.timeZone)
    return this.snapshot.invalid
  }

  changeTimeZone(timeZone: string): void {
    this.timeZone = timeZone
  }

  get valid(): ValidEvent[] {
    return this.snapshot.valid
  }
}

function validate(
  event: TimelineEvent,
  timeZone: string,
  seen: Set<string>,
): InvalidReason | null {
  if (event == null || typeof event !== 'object') return 'id'
  if (typeof event.id !== 'string' || event.id.length === 0) return 'id'
  if (!GRANULARITIES.has(event.granularity)) return 'granularity'
  if (typeof event.type !== 'string' || event.type.length === 0) return 'type'
  const start = parseTimeInput(event.start, timeZone)
  const end = parseTimeInput(event.end, timeZone)
  for (const reason of ['parse', 'gap', 'range'] as const) {
    if ((!start.ok && start.reason === reason) || (!end.ok && end.reason === reason)) return reason
  }
  if (!start.ok || !end.ok) return 'parse'
  if (end.ms < start.ms) return 'order'
  if (seen.has(event.id)) return 'duplicate-id'
  return null
}

function inRange(ms: number): TimeParseResult {
  if (ms < EC07_MIN || ms > EC07_MAX) return { ok: false, reason: 'range' }
  return { ok: true, ms }
}

function partsFrom(match: RegExpExecArray): Parts | null {
  const fraction = match[7]
  return {
    year: Number(match[1]),
    month: match[2] ? Number(match[2]) : 1,
    day: match[3] ? Number(match[3]) : 1,
    hour: match[4] ? Number(match[4]) : 0,
    minute: match[5] ? Number(match[5]) : 0,
    second: match[6] ? Number(match[6]) : 0,
    millisecond: fraction ? Number(fraction.padEnd(3, '0')) : 0,
  }
}

function utcMillis(parts: Parts): number {
  const date = new Date(0)
  date.setUTCFullYear(parts.year, parts.month - 1, parts.day)
  date.setUTCHours(parts.hour, parts.minute, parts.second, parts.millisecond)
  return date.getTime()
}

function calendarOk(parts: Parts): boolean {
  const date = new Date(utcMillis(parts))
  return date.getUTCFullYear() === parts.year
    && date.getUTCMonth() === parts.month - 1
    && date.getUTCDate() === parts.day
    && date.getUTCHours() === parts.hour
    && date.getUTCMinutes() === parts.minute
    && date.getUTCSeconds() === parts.second
    && date.getUTCMilliseconds() === parts.millisecond
}

function offsetMinutes(offset: string): number | null {
  const match = /^([+-])(\d{2})(?::?(\d{2}))?$/.exec(offset)
  if (!match) return null
  const minutes = Number(match[2]) * 60 + Number(match[3] ?? '0')
  if (Number(match[2]) > 23 || Number(match[3] ?? '0') > 59) return null
  return (match[1] === '+' ? 1 : -1) * minutes
}

function resolveWall(parts: Parts, timeZone: string): TimeParseResult {
  const text = [
    String(parts.year).padStart(4, '0'),
    '-',
    String(parts.month).padStart(2, '0'),
    '-',
    String(parts.day).padStart(2, '0'),
    ' ',
    String(parts.hour).padStart(2, '0'),
    ':',
    String(parts.minute).padStart(2, '0'),
    ':',
    String(parts.second).padStart(2, '0'),
    '.',
    String(parts.millisecond).padStart(3, '0'),
  ].join('')
  let seed
  try {
    seed = dayjs.tz(text, timeZone)
  } catch {
    return { ok: false, reason: 'parse' }
  }
  if (!seed.isValid()) return { ok: false, reason: 'parse' }
  const candidates: number[] = []
  for (const offset of OFFSETS_MINUTES) {
    const zoned = seed.add(offset, 'minute').tz(timeZone)
    if (
      zoned.year() === parts.year
      && zoned.month() === parts.month - 1
      && zoned.date() === parts.day
      && zoned.hour() === parts.hour
      && zoned.minute() === parts.minute
      && zoned.second() === parts.second
      && zoned.millisecond() === parts.millisecond
    ) {
      candidates.push(zoned.valueOf())
    }
  }
  if (candidates.length === 0) return { ok: false, reason: 'gap' }
  return inRange(Math.min(...candidates))
}
