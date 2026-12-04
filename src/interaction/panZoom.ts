// Copyright 2026 STUDIO Septigram
import { EC07_MAX, EC07_MIN } from '../time/parse'
import type { Direction } from '../types'
import { yToTime, type TimeRange } from '../layout/axis'

export function clampRange(startMs: number, endMs: number): TimeRange {
  let start = startMs
  let end = endMs
  if (end - start < 1) end = start + 1
  const span = end - start
  if (span >= EC07_MAX - EC07_MIN) return { startMs: EC07_MIN, endMs: EC07_MAX }
  if (start < EC07_MIN) {
    start = EC07_MIN
    end = EC07_MIN + span
  }
  if (end > EC07_MAX) {
    end = EC07_MAX
    start = EC07_MAX - span
  }
  if (start < EC07_MIN || end > EC07_MAX) return { startMs: EC07_MIN, endMs: EC07_MAX }
  if (end - start < 1) {
    if (start + 1 <= EC07_MAX) end = start + 1
    else start = end - 1
  }
  return { startMs: start, endMs: end }
}

export function panRange(range: TimeRange, deltaY: number, axisHeight: number, direction: Direction): TimeRange {
  const span = range.endMs - range.startMs
  const delta = (deltaY / axisHeight) * span
  if (direction === 'older-top') return clampRange(range.startMs + delta, range.endMs + delta)
  return clampRange(range.startMs - delta, range.endMs - delta)
}

export function wheelZoomFactor(deltaY: number): number {
  return 1.1 ** (deltaY / 100)
}

export function pinchZoomFactor(startDistance: number, distance: number): number {
  return startDistance / distance
}

export const SCROLLBAR_WIDTH = 12
export const SCROLLBAR_MIN_THUMB = 24

export function eventScrollBounds(events: { startMs: number; endMs: number }[]): TimeRange | null {
  let start = Infinity
  let end = -Infinity
  for (const event of events) {
    if (event.startMs < start) start = event.startMs
    if (event.endMs > end) end = event.endMs
  }
  if (!(end > start)) return null
  return { startMs: start, endMs: end }
}

export function expandScrollBounds(
  bounds: TimeRange,
  span: number,
  axisHeight: number,
  startRadius: number,
  endRadius: number,
): TimeRange {
  if (!(axisHeight > 0) || !(span >= 1)) return bounds
  const startPad = Math.max(0, startRadius) * span / axisHeight
  const endPad = Math.max(0, endRadius) * span / axisHeight
  return { startMs: bounds.startMs - startPad, endMs: bounds.endMs + endPad }
}

function thumbHeightFor(trackHeight: number, span: number, total: number): number {
  const proportional = (trackHeight * span) / total
  return Math.min(trackHeight, Math.max(Math.min(SCROLLBAR_MIN_THUMB, trackHeight), proportional))
}

export function thumbGeometry(
  range: TimeRange,
  trackHeight: number,
  direction: Direction,
  bounds: TimeRange | null,
): { top: number; height: number } {
  if (!(trackHeight > 0)) return { top: 0, height: 0 }
  if (!bounds) return { top: 0, height: trackHeight }
  const total = bounds.endMs - bounds.startMs
  const span = range.endMs - range.startMs
  if (!(total > span) || !(span >= 1)) return { top: 0, height: trackHeight }
  const height = thumbHeightFor(trackHeight, span, total)
  const travel = trackHeight - height
  if (travel <= 0) return { top: 0, height: trackHeight }
  const room = total - span
  const fraction = direction === 'older-top'
    ? (range.startMs - bounds.startMs) / room
    : (bounds.endMs - range.endMs) / room
  return { top: Math.min(travel, Math.max(0, fraction * travel)), height }
}

export function clampScrollRange(range: TimeRange, bounds: TimeRange | null): TimeRange | null {
  if (!bounds) return null
  const span = range.endMs - range.startMs
  const room = bounds.endMs - bounds.startMs
  if (!(room > span) || !(span >= 1)) return null
  let start = range.startMs
  if (start < bounds.startMs) start = bounds.startMs
  if (start + span > bounds.endMs) start = bounds.endMs - span
  return clampRange(start, start + span)
}

export function rangeFromThumb(
  thumbTop: number,
  thumbHeight: number,
  trackHeight: number,
  span: number,
  direction: Direction,
  bounds: TimeRange | null,
): TimeRange | null {
  if (!bounds) return null
  const total = bounds.endMs - bounds.startMs
  const used = span
  if (!(total > used) || !(used >= 1)) return null
  const travel = Math.max(0, trackHeight - thumbHeight)
  const fraction = travel <= 0 ? 0 : Math.min(1, Math.max(0, thumbTop / travel))
  const room = total - used
  if (direction === 'older-top') {
    const start = Math.round(bounds.startMs + fraction * room)
    return clampScrollRange({ startMs: start, endMs: start + used }, bounds)
  }
  const end = Math.round(bounds.endMs - fraction * room)
  return clampScrollRange({ startMs: end - used, endMs: end }, bounds)
}

export function centerOn(startMs: number, range: TimeRange): TimeRange {
  const span = range.endMs - range.startMs
  const start = startMs - span / 2
  return clampRange(start, start + span)
}

export function zoomRange(
  range: TimeRange,
  anchorY: number,
  axisHeight: number,
  factor: number,
  direction: Direction,
): TimeRange {
  const anchor = yToTime(anchorY, range, axisHeight, direction)
  let span = (range.endMs - range.startMs) * factor
  if (!(span >= 1)) span = 1
  const ratio = axisHeight === 0 ? 0 : anchorY / axisHeight
  if (direction === 'older-top') {
    const start = anchor - ratio * span
    return clampRange(start, start + span)
  }
  const end = anchor + ratio * span
  return clampRange(end - span, end)
}
