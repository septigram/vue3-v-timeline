// Copyright 2026 STUDIO Septigram
export interface ClusterEvent {
  id: string
  index: number
  startMs: number
  endMs: number
}

export interface PlacedGroup {
  id: string
  members: ClusterEvent[]
  displayIndex: number
  top: number
  height: number
  selected: ClusterEvent
}

export interface GroupMemory {
  id: string
  memberIds: string[]
  displayIndex: number
}

export interface Box {
  x: number
  y: number
  width: number
  height: number
}

export function inTimeWindow(startMs: number, endMs: number, rangeStart: number, rangeEnd: number): boolean {
  const eventStart = Math.min(startMs, endMs)
  const eventEnd = Math.max(startMs, endMs)
  return eventStart <= rangeEnd && eventEnd >= rangeStart
}

export function markerIntersectsAxis(
  startMs: number,
  endMs: number,
  yOf: (ms: number) => number,
  radius: number,
  axisHeight: number,
): boolean {
  const startY = yOf(startMs)
  const endY = yOf(endMs)
  const top = Math.min(startY, endY) - radius
  const bottom = Math.max(startY, endY) + radius
  return bottom >= -1e-6 && top <= axisHeight + 1e-6
}

export function boxesIntersect(left: Box, right: Box): boolean {
  return left.x <= right.x + right.width
    && left.x + left.width >= right.x
    && left.y <= right.y + right.height
    && left.y + left.height >= right.y
}

export function groupIdOf(members: readonly ClusterEvent[]): string {
  return members.map((member) => member.id).join('')
}

export function nextDisplayIndex(current: number, total: number): number {
  if (total < 2) return 1
  return current >= total ? 1 : current + 1
}

export function resolveDisplayIndex(
  memberIds: readonly string[],
  previous: readonly GroupMemory[],
  remembered: ReadonlyMap<string, number>,
): number {
  const total = memberIds.length
  const id = memberIds.join('')
  const known = remembered.get(id)
  if (known != null) return known > total ? 1 : known
  let best = 0
  let index = 1
  const ids = new Set(memberIds)
  for (const group of previous) {
    let intersection = 0
    for (const memberId of group.memberIds) {
      if (ids.has(memberId)) intersection += 1
    }
    if (intersection > best) {
      best = intersection
      index = group.displayIndex
    }
  }
  if (best === 0 || index > total) return 1
  return index
}

export function takeGroup(
  sorted: readonly ClusterEvent[],
  start: number,
  yOf: (startMs: number) => number,
  height: number,
): { members: ClusterEvent[]; next: number } {
  const leader = sorted[start]
  const top = yOf(leader.startMs)
  const bottom = top + Math.max(0, height)
  const members = [leader]
  let next = start + 1
  while (next < sorted.length) {
    const y = yOf(sorted[next].startMs)
    if (y < top - 1e-6 || y > bottom + 1e-6) break
    members.push(sorted[next])
    next += 1
  }
  return { members, next }
}

export function formGroups(
  events: readonly ClusterEvent[],
  yOf: (startMs: number) => number,
  heightOf: (event: ClusterEvent) => number,
): ClusterEvent[][] {
  const sorted = [...events].sort((left, right) => left.startMs - right.startMs || left.index - right.index)
  const groups: ClusterEvent[][] = []
  let index = 0
  while (index < sorted.length) {
    const step = takeGroup(sorted, index, yOf, heightOf(sorted[index]))
    groups.push(step.members)
    index = step.next
  }
  return groups
}

export function layoutGroups(
  events: readonly ClusterEvent[],
  yOf: (startMs: number) => number,
  heightOf: (event: ClusterEvent) => number,
  axisHeight: number,
  resolveIndex: (memberIds: readonly string[]) => number,
): PlacedGroup[] {
  let buckets = formGroups(events, yOf, heightOf)
  const initialCount = buckets.length
  for (let attempt = 0; attempt <= initialCount; attempt += 1) {
    const step = layoutOnce(buckets, yOf, heightOf, axisHeight, resolveIndex)
    if (step.kind === 'done') return step.placed
    buckets = step.buckets
  }
  return []
}

export function layoutOnce(
  buckets: ClusterEvent[][],
  yOf: (startMs: number) => number,
  heightOf: (event: ClusterEvent) => number,
  axisHeight: number,
  resolveIndex: (memberIds: readonly string[]) => number,
): { kind: 'done'; placed: PlacedGroup[] } | { kind: 'merge'; buckets: ClusterEvent[][] } {
  if (buckets.length === 0) return { kind: 'done', placed: [] }
  const drafts = buckets.map((members) => {
    const displayIndex = normalizeIndex(resolveIndex(members.map((member) => member.id)), members.length)
    const selected = members[displayIndex - 1]
    return { members, displayIndex, selected, height: heightOf(selected) }
  })
  const placed: PlacedGroup[] = []
  const occupied: { top: number; height: number; desired: number }[] = []
  const only = drafts.length === 1
  for (let index = 0; index < drafts.length; index += 1) {
    const draft = drafts[index]
    const desired = yOf(draft.selected.startMs)
    const top = placeTop(desired, draft.height, axisHeight, occupied, only)
    if (top == null) return mergeAt(buckets, index)
    occupied.push({ top, height: draft.height, desired })
    placed.push(placedGroup(draft, top))
  }
  return { kind: 'done', placed }
}

function placedGroup(
  draft: { members: ClusterEvent[]; displayIndex: number; selected: ClusterEvent; height: number },
  top: number,
): PlacedGroup {
  return {
    id: groupIdOf(draft.members),
    members: draft.members,
    displayIndex: draft.displayIndex,
    top,
    height: draft.height,
    selected: draft.selected,
  }
}

function mergeAt(
  buckets: ClusterEvent[][],
  failed: number,
): { kind: 'merge'; buckets: ClusterEvent[][] } {
  if (failed <= 0) {
    return { kind: 'merge', buckets: [mergeMembers(buckets[0], buckets[1]), ...buckets.slice(2)] }
  }
  return {
    kind: 'merge',
    buckets: [
      ...buckets.slice(0, failed - 1),
      mergeMembers(buckets[failed - 1], buckets[failed]),
      ...buckets.slice(failed + 1),
    ],
  }
}

function normalizeIndex(index: number, total: number): number {
  if (!Number.isFinite(index) || index < 1 || index > total) return 1
  return Math.floor(index)
}

function mergeMembers(left: readonly ClusterEvent[], right: readonly ClusterEvent[]): ClusterEvent[] {
  return [...left, ...right].sort((a, b) => a.startMs - b.startMs || a.index - b.index)
}

function placeTop(
  desired: number,
  height: number,
  axisHeight: number,
  placed: readonly { top: number; height: number; desired: number }[],
  only: boolean,
): number | null {
  if (height > axisHeight) {
    if (placed.length === 0 && only) return 0
    return null
  }
  let minTop = 0
  let maxTop = axisHeight - height
  for (const slot of placed) {
    if (desired >= slot.desired - 1e-6) {
      minTop = Math.max(minTop, slot.top + slot.height + 8)
    } else {
      maxTop = Math.min(maxTop, slot.top - 8 - height)
    }
  }
  if (minTop > maxTop + 1e-6) return null
  const candidates = [desired, minTop, maxTop]
  for (const slot of placed) {
    candidates.push(slot.top + slot.height + 8)
    candidates.push(slot.top - 8 - height)
  }
  let best: number | null = null
  let bestDistance = Number.POSITIVE_INFINITY
  for (const raw of candidates) {
    const top = Math.min(maxTop, Math.max(minTop, raw))
    if (!separated(top, height, placed)) continue
    const distance = Math.abs(top - desired)
    const below = top >= desired - 1e-6
    const bestBelow = best != null && best >= desired - 1e-6
    if (
      best == null
      || distance < bestDistance - 1e-6
      || (Math.abs(distance - bestDistance) <= 1e-6 && below && !bestBelow)
    ) {
      best = top
      bestDistance = distance
    }
  }
  return best
}

function separated(
  top: number,
  height: number,
  placed: readonly { top: number; height: number }[],
): boolean {
  const bottom = top + height
  for (const slot of placed) {
    const slotBottom = slot.top + slot.height
    if (bottom + 8 <= slot.top + 1e-6) continue
    if (top >= slotBottom + 8 - 1e-6) continue
    return false
  }
  return true
}

export function spillBounds(
  group: PlacedGroup,
  placed: readonly PlacedGroup[],
  axisHeight: number,
): { cursor: number; limit: number } | null {
  if (group.members.length < 2) return null
  const bottom = group.top + group.height
  let obstacle = axisHeight
  for (const other of placed) {
    if (other === group) continue
    if (other.top >= bottom - 1e-6 && other.top < obstacle) obstacle = other.top
  }
  if (obstacle - bottom < 48 - 1e-6) return null
  const limit = Math.abs(obstacle - axisHeight) <= 1e-6 ? axisHeight : obstacle - 8
  return { cursor: bottom + 8, limit }
}

export function spillOverlaps(
  placed: readonly PlacedGroup[],
  heightOf: (event: ClusterEvent) => number,
  axisHeight: number,
): PlacedGroup[] {
  const result: PlacedGroup[] = []
  const ordered = [...placed].sort((left, right) => left.top - right.top || left.selected.startMs - right.selected.startMs)
  for (const group of ordered) {
    const bounds = spillBounds(group, placed, axisHeight)
    if (bounds == null) {
      result.push(group)
      continue
    }
    const kept: ClusterEvent[] = []
    const added: PlacedGroup[] = []
    let cursor = bounds.cursor
    let blocked = false
    for (const member of group.members) {
      if (member.id === group.selected.id) continue
      if (blocked) {
        kept.push(member)
        continue
      }
      const height = heightOf(member)
      if (height > 0 && cursor + height <= bounds.limit + 1e-6) {
        added.push({
          id: groupIdOf([member]),
          members: [member],
          displayIndex: 1,
          top: cursor,
          height,
          selected: member,
        })
        cursor += height + 8
      } else {
        blocked = true
        kept.push(member)
      }
    }
    if (added.length === 0) {
      result.push(group)
      continue
    }
    const members = [group.selected, ...kept].sort((left, right) => left.startMs - right.startMs || left.index - right.index)
    const displayIndex = Math.max(1, members.findIndex((member) => member.id === group.selected.id) + 1)
    result.push({
      ...group,
      id: groupIdOf(members),
      members,
      displayIndex,
      selected: members[displayIndex - 1],
    })
    result.push(...added)
  }
  return result
}
