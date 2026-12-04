// Copyright 2026 STUDIO Septigram
import type { TimelineEvent } from '../types'

export function normalizeSelection(
  events: readonly TimelineEvent[],
  requested: readonly TimelineEvent[],
  validIds: ReadonlySet<string>,
): TimelineEvent[] {
  const byId = new Map<string, TimelineEvent>()
  for (const event of events) {
    if (!byId.has(event.id)) byId.set(event.id, event)
  }
  const result: TimelineEvent[] = []
  const position = new Map<string, number>()
  for (const item of requested) {
    if (!validIds.has(item.id)) continue
    const source = byId.get(item.id)
    if (!source) continue
    const existing = position.get(item.id)
    if (existing != null) {
      result.splice(existing, 1)
      for (const [id, index] of position) {
        if (index > existing) position.set(id, index - 1)
      }
    }
    position.set(item.id, result.length)
    result.push(source)
  }
  return result
}

export function sameIdSet(left: readonly string[], right: readonly string[]): boolean {
  if (left.length !== right.length) return false
  const ids = new Set(left)
  if (ids.size !== left.length) return false
  return right.every((id) => ids.has(id))
}

export function selectionInInputOrder(
  events: readonly TimelineEvent[],
  selectedIds: readonly string[],
): TimelineEvent[] {
  const ids = new Set(selectedIds)
  const result: TimelineEvent[] = []
  const seen = new Set<string>()
  for (const event of events) {
    if (!ids.has(event.id) || seen.has(event.id)) continue
    seen.add(event.id)
    result.push(event)
  }
  return result
}
