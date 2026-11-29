// Copyright 2026 STUDIO Septigram
import { describe, expect, it } from 'vitest'
import { timeToY, yToTime } from '../../../src/layout/axis'
import { panRange, wheelZoomFactor, zoomRange } from '../../../src/interaction/panZoom'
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
