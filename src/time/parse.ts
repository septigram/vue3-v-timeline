// Copyright 2026 STUDIO Septigram
import {
  TimelineError,
  type Granularity,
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
  startNull: boolean
  endNull: boolean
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

interface PreparedEvent {
  event: TimelineEvent
  index: number
  blocked: InvalidReason | null
  startNull: boolean
  endNull: boolean
  concreteStartMs: number | null
  concreteEndMs: number | null
}

export function interpretEvents(
  events: readonly TimelineEvent[],
  timeZone: string,
  now = Date.now(),
): InterpretResult {
  return resolvePrepared(prepareEvents(events, timeZone), timeZone, now)
}

/**
 * `null` でない端の絶対時刻は、タイムゾーン変更でも配列の差し替えまで保持する。
 * `null` の端は、タイムゾーンと現在単位が変わったときに解決し直す。
 */
export class EventTimeline {
  timeZone: string
  private prepared: PreparedEvent[] = []
  private snapshot: InterpretResult = { valid: [], invalid: [] }

  constructor(timeZone: string) {
    this.timeZone = timeZone
  }

  replace(events: readonly TimelineEvent[], now = Date.now()): TimelineInvalid[] {
    this.prepared = prepareEvents(events, this.timeZone)
    this.snapshot = resolvePrepared(this.prepared, this.timeZone, now)
    return this.snapshot.invalid
  }

  changeTimeZone(timeZone: string, now = Date.now()): void {
    this.timeZone = timeZone
    this.snapshot = resolvePrepared(this.prepared, this.timeZone, now)
  }

  refresh(now: number): boolean {
    const before = snapshotKey(this.snapshot)
    this.snapshot = resolvePrepared(this.prepared, this.timeZone, now)
    return before !== snapshotKey(this.snapshot)
  }

  nextWake(now: number): number | null {
    let wake: number | null = null
    const consider = (at: number) => {
      if (at > now && (wake == null || at < wake)) wake = at
    }
    const open = new Map(this.prepared.map((item) => [item.index, item]))
    for (const item of this.snapshot.valid) {
      if (!item.startNull && !item.endNull) continue
      const source = open.get(item.index)
      const unit = unitBounds(now, item.event.granularity, this.timeZone)
      if (unit) consider(unit.endMs)
      if (source?.endNull && source.concreteStartMs != null && source.concreteStartMs >= now) {
        consider(source.concreteStartMs + 1)
      }
      if (source?.startNull && source.concreteEndMs != null && source.concreteEndMs > now) {
        consider(source.concreteEndMs)
      }
    }
    return wake
  }

  get valid(): ValidEvent[] {
    return this.snapshot.valid
  }

  get invalid(): TimelineInvalid[] {
    return this.snapshot.invalid
  }
}

function prepareEvents(events: readonly TimelineEvent[], timeZone: string): PreparedEvent[] {
  return events.map((event, index) => prepareEvent(event, index, timeZone))
}

function prepareEvent(event: TimelineEvent, index: number, timeZone: string): PreparedEvent {
  const empty: PreparedEvent = {
    event,
    index,
    blocked: 'id',
    startNull: false,
    endNull: false,
    concreteStartMs: null,
    concreteEndMs: null,
  }
  if (event == null || typeof event !== 'object') return empty
  if (typeof event.id !== 'string' || event.id.length === 0) return empty
  if (!GRANULARITIES.has(event.granularity)) return { ...empty, blocked: 'granularity' }
  if (typeof event.type !== 'string' || event.type.length === 0) return { ...empty, blocked: 'type' }
  const startNull = event.start === null
  const endNull = event.end === null
  const start = event.start === null ? null : parseTimeInput(event.start, timeZone)
  const end = event.end === null ? null : parseTimeInput(event.end, timeZone)
  for (const reason of ['parse', 'gap', 'range'] as const) {
    if ((start && !start.ok && start.reason === reason) || (end && !end.ok && end.reason === reason)) {
      return {
        ...empty,
        blocked: reason,
        startNull,
        endNull,
        concreteStartMs: start?.ok ? start.ms : null,
        concreteEndMs: end?.ok ? end.ms : null,
      }
    }
  }
  if ((start && !start.ok) || (end && !end.ok)) {
    return { ...empty, blocked: 'parse', startNull, endNull }
  }
  return {
    event,
    index,
    blocked: null,
    startNull,
    endNull,
    concreteStartMs: start?.ok ? start.ms : null,
    concreteEndMs: end?.ok ? end.ms : null,
  }
}

function resolvePrepared(prepared: readonly PreparedEvent[], timeZone: string, now: number): InterpretResult {
  const valid: ValidEvent[] = []
  const invalid: TimelineInvalid[] = []
  const seen = new Set<string>()
  for (const item of prepared) {
    if (item.blocked) {
      invalid.push(invalidOf(item, item.blocked))
      continue
    }
    const resolved = resolveOpen(item, timeZone, now)
    if (!resolved.ok) {
      invalid.push(invalidOf(item, resolved.reason))
      continue
    }
    if (seen.has(item.event.id)) {
      invalid.push(invalidOf(item, 'duplicate-id'))
      continue
    }
    seen.add(item.event.id)
    valid.push({
      event: item.event,
      index: item.index,
      startMs: resolved.startMs,
      endMs: resolved.endMs,
      startNull: item.startNull,
      endNull: item.endNull,
    })
  }
  return { valid, invalid }
}

function resolveOpen(
  item: PreparedEvent,
  timeZone: string,
  now: number,
): { ok: true; startMs: number; endMs: number } | { ok: false; reason: 'range' | 'order' } {
  const granularity = item.event.granularity
  if (!item.startNull && !item.endNull) {
    return acceptRange(item.concreteStartMs ?? Number.NaN, item.concreteEndMs ?? Number.NaN)
  }
  if (item.startNull && item.endNull) return acceptUnit(now, granularity, timeZone)
  if (item.endNull && item.concreteStartMs != null) {
    if (item.concreteStartMs < now) {
      const unit = unitBounds(now, granularity, timeZone)
      if (!unit) return { ok: false, reason: 'range' }
      return acceptRange(item.concreteStartMs, unit.endMs)
    }
    return acceptUnit(item.concreteStartMs, granularity, timeZone)
  }
  if (item.startNull && item.concreteEndMs != null) {
    if (item.concreteEndMs > now) {
      const unit = unitBounds(now, granularity, timeZone)
      if (!unit) return { ok: false, reason: 'range' }
      return acceptRange(unit.startMs, item.concreteEndMs)
    }
    return acceptUnit(item.concreteEndMs, granularity, timeZone)
  }
  return { ok: false, reason: 'range' }
}

function acceptUnit(
  ms: number,
  granularity: Granularity,
  timeZone: string,
): { ok: true; startMs: number; endMs: number } | { ok: false; reason: 'range' | 'order' } {
  const unit = unitBounds(ms, granularity, timeZone)
  if (!unit) return { ok: false, reason: 'range' }
  return acceptRange(unit.startMs, unit.endMs)
}

function acceptRange(
  startMs: number,
  endMs: number,
): { ok: true; startMs: number; endMs: number } | { ok: false; reason: 'range' | 'order' } {
  if (
    !Number.isFinite(startMs)
    || !Number.isFinite(endMs)
    || startMs < EC07_MIN
    || startMs > EC07_MAX
    || endMs < EC07_MIN
    || endMs > EC07_MAX
  ) {
    return { ok: false, reason: 'range' }
  }
  if (endMs < startMs) return { ok: false, reason: 'order' }
  return { ok: true, startMs, endMs }
}

function unitBounds(
  ms: number,
  granularity: Granularity,
  timeZone: string,
): { startMs: number; endMs: number } | null {
  try {
    const start = dayjs(ms).tz(timeZone).startOf(granularity)
    if (!start.isValid()) return null
    const end = start.add(1, granularity)
    if (!end.isValid()) return null
    const startMs = start.valueOf()
    const endMs = end.valueOf()
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) return null
    return { startMs, endMs }
  } catch {
    return null
  }
}

function invalidOf(item: PreparedEvent, reason: InvalidReason): TimelineInvalid {
  return {
    index: item.index,
    id: typeof item.event?.id === 'string' ? item.event.id : undefined,
    reason,
  }
}

function snapshotKey(snapshot: InterpretResult): string {
  return snapshot.valid.map((item) => `${item.index}:${item.startMs}:${item.endMs}`).join('|')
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
