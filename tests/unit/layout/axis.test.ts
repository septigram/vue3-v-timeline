// Copyright 2026 STUDIO Septigram
import { describe, expect, it } from 'vitest'
import { timeToY, yToTime } from '../../../src/layout/axis'
import {
  centerOn,
  clampScrollRange,
  eventScrollBounds,
  expandScrollBounds,
  panRange,
  rangeFromThumb,
  thumbGeometry,
  wheelZoomFactor,
  zoomRange,
} from '../../../src/interaction/panZoom'
import { EC07_MAX, EC07_MIN } from '../../../src/time/parse'

describe('UT-AXIS-01', () => {
  it('older-top と older-bottom で両端の絶対時刻が入れ替わる', () => {
    const range = { startMs: 1_000, endMs: 5_000 }
    expect(yToTime(0, range, 400, 'older-top')).toBe(1_000)
    expect(yToTime(400, range, 400, 'older-top')).toBe(5_000)
    expect(yToTime(0, range, 400, 'older-bottom')).toBe(5_000)
    expect(yToTime(400, range, 400, 'older-bottom')).toBe(1_000)
    expect(timeToY(1_000, range, 400, 'older-top')).toBe(0)
    expect(timeToY(5_000, range, 400, 'older-bottom')).toBe(0)
  })
})

describe('UT-AXIS-02', () => {
  it('deltaY の符号と方向に従って範囲を平行移動する', () => {
    const range = { startMs: 0, endMs: 1_000 }
    expect(panRange(range, 50, 200, 'older-top')).toEqual({ startMs: 250, endMs: 1_250 })
    expect(panRange(range, -50, 200, 'older-top')).toEqual({ startMs: -250, endMs: 750 })
    expect(panRange(range, 50, 200, 'older-bottom')).toEqual({ startMs: -250, endMs: 750 })
    expect(panRange(range, -50, 200, 'older-bottom')).toEqual({ startMs: 250, endMs: 1_250 })
  })
})

describe('UT-AXIS-03', () => {
  it('アンカーの絶対時刻を同じ Y に残し、EC-07 の外では端を固定する', () => {
    const range = { startMs: 1_000_000, endMs: 2_000_000 }
    const factor = wheelZoomFactor(50)
    expect(factor).toBeCloseTo(1.1 ** 0.5)
    const zoomed = zoomRange(range, 100, 400, factor, 'older-top')
    expect(yToTime(100, zoomed, 400, 'older-top')).toBeCloseTo(yToTime(100, range, 400, 'older-top'))
    const bottom = zoomRange(range, 100, 400, factor, 'older-bottom')
    expect(yToTime(100, bottom, 400, 'older-bottom')).toBeCloseTo(yToTime(100, range, 400, 'older-bottom'))
    const escaped = zoomRange(
      { startMs: EC07_MIN + 10, endMs: EC07_MIN + 1_000 },
      0,
      400,
      100,
      'older-top',
    )
    expect(escaped.startMs).toBeGreaterThanOrEqual(EC07_MIN)
    expect(escaped.endMs).toBeLessThanOrEqual(EC07_MAX)
    expect(escaped.startMs).toBeLessThan(escaped.endMs)
    const wide = zoomRange({ startMs: EC07_MIN, endMs: EC07_MAX }, 200, 400, 2, 'older-top')
    expect(wide).toEqual({ startMs: EC07_MIN, endMs: EC07_MAX })
  })
})

describe('UT-AXIS-04', () => {
  it('つまみは最古の開始から最新の終了までを表し、その外へは出ない', () => {
    const bounds = { startMs: 1_000, endMs: 11_000 }
    const span = 100
    const track = 400
    expect(eventScrollBounds([])).toBeNull()
    expect(eventScrollBounds([{ startMs: 5, endMs: 5 }])).toBeNull()
    expect(eventScrollBounds([
      { startMs: 3_000, endMs: 4_000 },
      { startMs: 1_000, endMs: 1_000 },
      { startMs: 8_000, endMs: 11_000 },
    ])).toEqual(bounds)
    const earliest = { startMs: bounds.startMs, endMs: bounds.startMs + span }
    const atStart = thumbGeometry(earliest, track, 'older-top', bounds)
    expect(atStart.top).toBe(0)
    expect(atStart.height).toBe(24)
    expect(rangeFromThumb(atStart.top, atStart.height, track, span, 'older-top', bounds)).toEqual(earliest)
    const latest = { startMs: bounds.endMs - span, endMs: bounds.endMs }
    expect(thumbGeometry(latest, track, 'older-top', bounds).top).toBeCloseTo(track - 24, 4)
    expect(thumbGeometry(latest, track, 'older-bottom', bounds).top).toBeCloseTo(0, 4)
    expect(thumbGeometry(earliest, track, 'older-bottom', bounds).top).toBeCloseTo(track - 24, 4)
    expect(rangeFromThumb(track, 24, track, span, 'older-top', bounds)).toEqual(latest)
    expect(rangeFromThumb(-100, 24, track, span, 'older-top', bounds)?.startMs).toBe(bounds.startMs)
    const midTop = (track - 24) / 2
    const mid = rangeFromThumb(midTop, 24, track, span, 'older-top', bounds)
    expect(mid && thumbGeometry(mid, track, 'older-top', bounds).top).toBeCloseTo(midTop, 3)
    const covered = { startMs: 0, endMs: 20_000 }
    expect(thumbGeometry(covered, track, 'older-top', bounds)).toEqual({ top: 0, height: track })
    expect(rangeFromThumb(10, track, track, covered.endMs - covered.startMs, 'older-top', bounds)).toBeNull()
    expect(thumbGeometry(earliest, track, 'older-top', null)).toEqual({ top: 0, height: track })
    expect(clampScrollRange({ startMs: 900, endMs: 1_000 }, bounds)).toEqual(earliest)
    expect(clampScrollRange({ startMs: 10_950, endMs: 11_050 }, bounds)).toEqual(latest)
    expect(clampScrollRange(covered, bounds)).toBeNull()
  })

  it('両端へ半径ぶん足すと、端のマーカー中心は半径だけ内側に入る', () => {
    const core = { startMs: 1_000, endMs: 2_000 }
    const span = 100
    const height = 200
    const radius = 10
    const bounds = expandScrollBounds(core, span, height, radius, radius)
    expect(bounds.endMs - bounds.startMs - (core.endMs - core.startMs)).toBe(radius * 2 * span / height)
    const atStart = { startMs: bounds.startMs, endMs: bounds.startMs + span }
    expect(timeToY(core.startMs, atStart, height, 'older-top')).toBeCloseTo(radius)
    const atEnd = { startMs: bounds.endMs - span, endMs: bounds.endMs }
    expect(height - timeToY(core.endMs, atEnd, height, 'older-top')).toBeCloseTo(radius)
    expect(timeToY(core.endMs, atEnd, height, 'older-bottom')).toBeCloseTo(radius)
    const uneven = expandScrollBounds(core, span, height, 4, 8)
    expect(uneven.startMs).toBe(core.startMs - 4 * span / height)
    expect(uneven.endMs).toBe(core.endMs + 8 * span / height)
  })
})

describe('UT-AXIS-05', () => {
  it('開始瞬間を範囲の中央へ置き、EC-07 の外では端へ寄せる', () => {
    const period = { startMs: 1_000, endMs: 5_000 }
    const centered = centerOn(1_800, period)
    expect(centered.endMs - centered.startMs).toBe(period.endMs - period.startMs)
    expect((centered.startMs + centered.endMs) / 2).toBe(1_800)
    expect(yToTime(200, centered, 400, 'older-top')).toBe(1_800)
    expect(yToTime(200, centered, 400, 'older-bottom')).toBe(1_800)
    const point = centerOn(1_800, period)
    expect(point).toEqual(centered)
    const full = centerOn(EC07_MIN + 1_000, { startMs: EC07_MIN, endMs: EC07_MAX })
    expect(full).toEqual({ startMs: EC07_MIN, endMs: EC07_MAX })
    expect((full.startMs + full.endMs) / 2).not.toBe(EC07_MIN + 1_000)
    const yearOne = centerOn(EC07_MIN, { startMs: 10_000, endMs: 20_000 })
    expect(yearOne.startMs).toBe(EC07_MIN)
    expect(yearOne.endMs - yearOne.startMs).toBe(10_000)
    expect((yearOne.startMs + yearOne.endMs) / 2).not.toBe(EC07_MIN)
    expect(timeToY(1_800, centered, 400, 'older-top')).toBeCloseTo(200)
  })
})
