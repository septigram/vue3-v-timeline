// Copyright 2026 STUDIO Septigram
import { describe, expect, it } from 'vitest'
import { normalizeSelection, sameIdSet, selectionInInputOrder } from '../../../src/interaction/selection'
import type { TimelineEvent } from '../../../src/types'

function event(id: string): TimelineEvent {
  return { id, start: 0, end: 0, granularity: 'second', type: 'note' }
}

describe('UT-SELECT-01', () => {
  it('無効と配列外を捨て、重複は末尾へ移し、返す順は入力順である', () => {
    const first = event('a')
    const second = event('b')
    const third = event('c')
    const events = [first, second, third]
    const valid = new Set(['a', 'b', 'c'])
    const normalized = normalizeSelection(events, [event('missing'), event('a'), event('b'), event('a'), event('void')], valid)
    expect(normalized).toEqual([second, first])
    expect(normalized[0]).toBe(second)
    expect(normalized[1]).toBe(first)
    expect(normalizeSelection(events, [], valid)).toEqual([])
    expect(sameIdSet(['b', 'a'], ['a', 'b'])).toBe(true)
    expect(sameIdSet(['a'], ['a', 'b'])).toBe(false)
    expect(selectionInInputOrder(events, ['c', 'a']).map((item) => item.id)).toEqual(['a', 'c'])
    expect(selectionInInputOrder(events, ['c', 'a'])[0]).toBe(first)
  })
})
