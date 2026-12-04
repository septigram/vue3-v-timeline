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
  it('重なる順に直径の 1/n だけ右へずらし、直径を超える順位も描く', () => {
    const markers = [0, 1, 2, 3, 4, 5, 6].map((order) => draft(String(order), 10, 6, 100, order))
    const placed = placeMarkerOffsets(markers)
    expect(placed.map((marker) => marker.offset)).toEqual([0, 6, 4, 3, 2.4, 2, 12 / 7])
    expect(placed.every((marker) => marker.draw)).toBe(true)
    expect(placed[6].rank).toBe(7)
    const dense = Array.from({ length: 13 }, (_, order) => draft(String(order), 10, 6, 100, order))
    const densePlaced = placeMarkerOffsets(dense)
    expect(densePlaced[12].rank).toBe(13)
    expect(densePlaced[12].offset).toBe(12 / 13)
    expect(densePlaced.every((marker) => marker.draw)).toBe(true)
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
    expect(placed.find((marker) => marker.id === 'later')?.offset).toBe(6)
  })

  it('直接重ならないマーカーは、期間マーカーや隣を介しても消えない', () => {
    const long = draft('long', 0, 6, 0, 0, 200)
    const points = [0, 40, 80, 120, 160, 200].map((top, order) => draft(`p${order}`, top, 6, 10 + order, order + 1))
    const placed = placeMarkerOffsets([long, ...points])
    expect(placed.every((marker) => marker.draw)).toBe(true)
    expect(placed.find((marker) => marker.id === 'long')?.rank).toBe(1)
    expect(points.every((_, order) => placed.find((marker) => marker.id === `p${order}`)?.rank === 2)).toBe(true)

    const chain = [0, 1, 2, 3, 4, 5, 6, 7].map((order) => draft(String(order), order * 10, 6, order, order))
    const chained = placeMarkerOffsets(chain)
    expect(chained.every((marker) => marker.draw)).toBe(true)
    expect(chained[0].rank).toBe(1)
    expect(chained.slice(1).every((marker) => marker.rank === 2)).toBe(true)
  })

  it('画面の下にある開始の早いマーカーも、上の期間マーカーの順位に入る', () => {
    const placed = placeMarkerOffsets([
      draft('upper', 0, 6, 100, 1, 100),
      draft('lower', 80, 6, 0, 0),
    ])
    expect(placed.find((marker) => marker.id === 'lower')?.rank).toBe(1)
    expect(placed.find((marker) => marker.id === 'upper')?.rank).toBe(2)
  })
})
