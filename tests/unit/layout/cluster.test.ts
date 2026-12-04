// Copyright 2026 STUDIO Septigram
import { describe, expect, it } from 'vitest'
import {
  boxesIntersect,
  formGroups,
  inTimeWindow,
  layoutGroups,
  markerIntersectsAxis,
  nextDisplayIndex,
  resolveDisplayIndex,
  spillOverlaps,
  type ClusterEvent,
  type PlacedGroup,
} from '../../../src/layout/cluster'

function at(id: string, startMs: number, endMs = startMs, index = 0): ClusterEvent {
  return { id, index, startMs, endMs }
}

describe('UT-CLUSTER-01', () => {
  it('先頭の枠の下端より下は次の群にし、収まらない群を併合し、巨大スロットは上端 0 に置く', () => {
    const yOf = (ms: number) => ms
    const height = (event: ClusterEvent) => event.id === 'tall' ? 80 : 36
    expect(formGroups([at('a', 0), at('b', 36)], yOf, () => 36).map((group) => group.map((member) => member.id))).toEqual([['a', 'b']])
    expect(formGroups([at('a', 0), at('b', 37)], yOf, () => 36)).toHaveLength(2)
    expect(formGroups([at('a', 0), at('b', 30), at('c', 70)], yOf, () => 36).map((group) => group.map((member) => member.id))).toEqual([['a', 'b'], ['c']])
    expect(formGroups([
      at('a', 0, 100),
      at('b', 200, 210),
    ], yOf, height)).toHaveLength(2)
    expect(formGroups([at('tall', 0), at('b', 50)], yOf, height)).toHaveLength(1)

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
      [at('a', 100), at('b', 226)],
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
  it('時間窓は表示範囲と一致し、マーカーの一部が軸に掛かるイベントだけを候補にする', () => {
    expect(inTimeWindow(100, 100, 100, 200)).toBe(true)
    expect(inTimeWindow(200, 200, 100, 200)).toBe(true)
    expect(inTimeWindow(0, 0, 100, 200)).toBe(false)
    expect(inTimeWindow(300, 300, 100, 200)).toBe(false)
    expect(inTimeWindow(50, 250, 100, 200)).toBe(true)
    expect(inTimeWindow(-100, 400, 100, 200)).toBe(true)
    expect(inTimeWindow(-100, 99, 100, 200)).toBe(false)
    expect(inTimeWindow(201, 500, 100, 200)).toBe(false)
    const yOf = (ms: number) => ms
    const radius = 6
    const height = 100
    expect(markerIntersectsAxis(-7, -7, yOf, radius, height)).toBe(false)
    expect(markerIntersectsAxis(-6, -6, yOf, radius, height)).toBe(true)
    expect(markerIntersectsAxis(106, 106, yOf, radius, height)).toBe(true)
    expect(markerIntersectsAxis(107, 107, yOf, radius, height)).toBe(false)
    expect(markerIntersectsAxis(-100, 400, yOf, radius, height)).toBe(true)
    expect(markerIntersectsAxis(-80, -7, yOf, radius, height)).toBe(false)
    const viewport = { x: 0, y: 0, width: 100, height: 100 }
    expect(boxesIntersect({ x: 90, y: 90, width: 20, height: 20 }, viewport)).toBe(true)
    expect(boxesIntersect({ x: 101, y: 0, width: 10, height: 10 }, viewport)).toBe(false)
    const visible = [at('peek', -6), at('in', 40), at('cross', -100, 400), at('out', -80)].filter((event) =>
      markerIntersectsAxis(event.startMs, event.endMs, yOf, radius, height))
    const groups = formGroups(visible, yOf, () => 50)
    expect(visible.map((event) => event.id)).toEqual(['peek', 'in', 'cross'])
    expect(groups).toHaveLength(2)
    expect(groups[0].map((event) => event.id)).toEqual(['cross'])
    expect(groups[1].map((event) => event.id)).toEqual(['peek', 'in'])
  })
})

describe('UT-CLUSTER-03', () => {
  function placed(
    id: string,
    top: number,
    height: number,
    members: ClusterEvent[],
    selected = members[0],
  ): PlacedGroup {
    return {
      id,
      members,
      displayIndex: members.findIndex((member) => member.id === selected.id) + 1,
      top,
      height,
      selected,
    }
  }

  it('枠の下の空きが 48px 以上のとき、選択中以外を空きへ置き、入らないものは群に残す', () => {
    const head = placed('abcd', 100, 40, [at('a', 0), at('b', 1), at('c', 2), at('d', 3)])
    const next = placed('z', 300, 20, [at('z', 200)])
    const heights = new Map([['b', 36], ['c', 36], ['d', 80]])
    const spilled = spillOverlaps(
      [head, next],
      (event) => heights.get(event.id) ?? 0,
      400,
    )
    const source = spilled.find((group) => group.members.some((member) => member.id === 'a'))
    expect(source?.members.map((member) => member.id)).toEqual(['a', 'd'])
    expect(source?.top).toBe(100)
    expect(spilled.filter((group) => group.members.length === 1).map((group) => [group.selected.id, group.top])).toEqual([
      ['b', 148],
      ['c', 192],
      ['z', 300],
    ])

    const tight = spillOverlaps([head], (event) => 36, 180)
    expect(tight).toHaveLength(1)
    expect(tight[0].members).toHaveLength(4)
  })
})
