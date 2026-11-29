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
