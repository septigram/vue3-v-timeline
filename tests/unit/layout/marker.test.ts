// Copyright 2026 STUDIO Septigram
import { describe, expect, it } from 'vitest'
import { markerPath, placeMarkerOffsets, type MarkerDraft } from '../../../src/layout/marker'

function draft(id: string, top: number, radius = 6, startMs = 0, order = 0, bottom = top): MarkerDraft {
  return { id, startMs, order, top, bottom, radius }
}

describe('marker shape', () => {
  it('点は上半円と下半円が同じ高さで円になる', () => {
    expect(markerPath(10, 20, 20, 6)).toBe(
      'M 4 20 A 6 6 0 0 1 16 20 L 16 20 A 6 6 0 0 1 4 20 Z',
    )
  })

  it('期間は上端の上半円、直径幅の矩形、下端の下半円になる', () => {
    expect(markerPath(10, 20, 50, 6)).toBe(
      'M 4 20 A 6 6 0 0 1 16 20 L 16 50 A 6 6 0 0 1 4 50 Z',
    )
  })
})

describe('marker overlap', () => {
  it('重なる順に半径の 1/n だけ右へずらし、半径を超える順位は描かない', () => {
    const markers = [0, 1, 2, 3, 4, 5, 6].map((order) => draft(String(order), 10, 6, 100, order))
    const placed = placeMarkerOffsets(markers)
    expect(placed.map((marker) => marker.offset)).toEqual([0, 3, 2, 1.5, 1.2, 1, 6 / 7])
    expect(placed.map((marker) => marker.draw)).toEqual([true, true, true, true, true, true, false])
    expect(placed[6].rank).toBe(7)
  })

  it('縦に離れたマーカーはそれぞれ 1 件目として軸上に残る', () => {
    const placed = placeMarkerOffsets([
      draft('a', 0, 6, 1, 0),
      draft('b', 30, 6, 2, 1),
    ])
    expect(placed.every((marker) => marker.rank === 1 && marker.offset === 0 && marker.draw)).toBe(true)
  })

  it('開始が早いマーカーを 1 件目にする', () => {
    const placed = placeMarkerOffsets([
      draft('later', 10, 6, 200, 1),
      draft('earlier', 10, 6, 100, 0),
    ])
    expect(placed.find((marker) => marker.id === 'earlier')?.rank).toBe(1)
    expect(placed.find((marker) => marker.id === 'later')?.offset).toBe(3)
  })
})
