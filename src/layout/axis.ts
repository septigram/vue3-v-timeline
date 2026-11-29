// Copyright 2026 STUDIO Septigram
import type { Direction } from '../types'

export interface TimeRange {
  startMs: number
  endMs: number
}

export function timeToY(ms: number, range: TimeRange, axisHeight: number, direction: Direction): number {
  const span = range.endMs - range.startMs
  const ratio = span === 0 ? 0 : (ms - range.startMs) / span
  if (direction === 'older-top') return ratio * axisHeight
  return (1 - ratio) * axisHeight
}

export function yToTime(y: number, range: TimeRange, axisHeight: number, direction: Direction): number {
  const ratio = axisHeight === 0 ? 0 : y / axisHeight
  const span = range.endMs - range.startMs
  if (direction === 'older-top') return range.startMs + ratio * span
  return range.endMs - ratio * span
}
