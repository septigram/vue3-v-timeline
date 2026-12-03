// Copyright 2026 STUDIO Septigram
import { describe, expect, it } from 'vitest'
import {
  boxesIntersect,
  formGroups,
  inTimeWindow,
  layoutGroups,
  nextDisplayIndex,
  resolveDisplayIndex,
  type ClusterEvent,
} from '../../../src/layout/cluster'

function at(id: string, startMs: number, endMs = startMs, index = 0): ClusterEvent {
  return { id, index, startMs, endMs }
}

describe('UT-CLUSTER-01', () => {
  it('48px 未満を同一群にし、収まらない群を併合し、巨大スロットは上端 0 に置く', () => {
    const yOf = (ms: number) => ms
    expect(formGroups([at('a', 0), at('b', 47)], yOf)).toHaveLength(1)
    expect(formGroups([at('a', 0), at('b', 48)], yOf)).toHaveLength(2)
    expect(formGroups([
      at('a', 0, 100),
      at('b', 200, 210),
    ], yOf)).toHaveLength(2)

    const mergedBack = layoutGroups(
      [at('a', 0), at('b', 80)],
      yOf,
      (event) => event.id === 'a' ? 40 : 80,
      100,
      () => 1,
    )
    expect(mergedBack).toHaveLength(1)
    expect(mergedBack[0].members.map((member) => member.id)).toEqual(['a', 'b'])

    const mergedForward = layoutGroups(
      [at('a', 0), at('b', 80)],
      yOf,
      (event) => event.id === 'a' ? 180 : 20,
      100,
      () => 1,
    )
    expect(mergedForward).toHaveLength(1)
    expect(mergedForward[0].members.map((member) => member.id)).toEqual(['a', 'b'])
    expect(mergedForward[0].top).toBe(0)

    const huge = layoutGroups([at('only', 10)], yOf, () => 180, 100, () => 1)
    expect(huge).toHaveLength(1)
    expect(huge[0].top).toBe(0)

    const keptBelow = layoutGroups(
      [at('a', 100), at('b', 148)],
      yOf,
      (event) => event.id === 'a' ? 120 : 20,
      400,
      () => 1,
    )
    expect(keptBelow.map((group) => group.top)).toEqual([100, 228])

    const keptAbove = layoutGroups(
      [at('a', 0), at('b', 48)],
      (ms) => 300 - ms,
      (event) => event.id === 'a' ? 20 : 140,
      500,
      () => 1,
    )
    expect(keptAbove.map((group) => group.top)).toEqual([300, 152])
    expect(keptAbove[1].top + keptAbove[1].height + 8).toBeLessThanOrEqual(keptAbove[0].top)
  })
})

describe('UT-CLUSTER-02', () => {
  it('表示番号を循環し、件数を超えた番号は 1 に戻し、超えない番号は id ではなく維持する', () => {
    expect([1, nextDisplayIndex(1, 3), nextDisplayIndex(2, 3), nextDisplayIndex(3, 3)]).toEqual([1, 2, 3, 1])
    const members = ['a', 'b', 'c']
    expect(resolveDisplayIndex(members, [], new Map([['abc', 4]]))).toBe(1)
    expect(resolveDisplayIndex(['a', 'b'], [{ id: 'abx', memberIds: ['a', 'b', 'x'], displayIndex: 2 }], new Map())).toBe(2)
    expect(resolveDisplayIndex(['a', 'z'], [{ id: 'ab', memberIds: ['a', 'b'], displayIndex: 2 }], new Map())).toBe(2)
    const kept = resolveDisplayIndex(['b', 'c'], [{ id: 'abc', memberIds: ['a', 'b', 'c'], displayIndex: 2 }], new Map())
    expect(kept).toBe(2)
  })
})

describe('UT-VIRT-01', () => {
  it('時間窓の端を含め、交差しない矩形は描画対象から外し、全件数は窓内の群で数える', () => {
    expect(inTimeWindow(0, 0, 100, 200)).toBe(true)
    expect(inTimeWindow(300, 300, 100, 200)).toBe(true)
    expect(inTimeWindow(301, 301, 100, 200)).toBe(false)
    expect(inTimeWindow(-1, -1, 100, 200)).toBe(false)
    expect(inTimeWindow(50, 250, 100, 200)).toBe(true)
    expect(inTimeWindow(-100, 400, 100, 200)).toBe(true)
    expect(inTimeWindow(-100, -1, 100, 200)).toBe(false)
    expect(inTimeWindow(301, 500, 100, 200)).toBe(false)
    const viewport = { x: 0, y: 0, width: 100, height: 100 }
    expect(boxesIntersect({ x: 90, y: 90, width: 20, height: 20 }, viewport)).toBe(true)
    expect(boxesIntersect({ x: 101, y: 0, width: 10, height: 10 }, viewport)).toBe(false)
    const windowed = [at('in', 100), at('near', 110), at('edge', 300), at('out', 301)].filter((event) =>
      inTimeWindow(event.startMs, event.endMs, 100, 200))
    const groups = formGroups(windowed, () => 0)
    expect(windowed.map((event) => event.id)).toEqual(['in', 'near', 'edge'])
    expect(groups).toHaveLength(1)
    expect(groups[0]).toHaveLength(3)
  })
})
