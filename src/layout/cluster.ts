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
  const span = rangeEnd - rangeStart
  const windowStart = rangeStart - span
  const windowEnd = rangeEnd + span
  const eventStart = Math.min(startMs, endMs)
  const eventEnd = Math.max(startMs, endMs)
  return eventStart <= windowEnd && eventEnd >= windowStart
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

export function formGroups(
  events: readonly ClusterEvent[],
  yOf: (startMs: number) => number,
): ClusterEvent[][] {
  const sorted = [...events].sort((left, right) => left.startMs - right.startMs || left.index - right.index)
  const groups: ClusterEvent[][] = []
  let current: ClusterEvent[] = []
  let lastY = 0
  for (const event of sorted) {
    const y = yOf(event.startMs)
    if (current.length === 0 || Math.abs(y - lastY) < 48) {
      current.push(event)
      lastY = y
    } else {
      groups.push(current)
      current = [event]
      lastY = y
    }
  }
  if (current.length > 0) groups.push(current)
  return groups
}

export function layoutGroups(
  events: readonly ClusterEvent[],
  yOf: (startMs: number) => number,
  heightOf: (event: ClusterEvent) => number,
  axisHeight: number,
  resolveIndex: (memberIds: readonly string[]) => number,
): PlacedGroup[] {
  let buckets = formGroups(events, yOf)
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
  let failed = -1
  for (let index = 0; index < drafts.length; index += 1) {
    const draft = drafts[index]
    const desired = yOf(draft.selected.startMs)
    const top = placeTop(desired, draft.height, axisHeight, occupied, drafts.length === 1)
    if (top == null) {
      failed = index
      break
    }
    occupied.push({ top, height: draft.height, desired })
    placed.push({
      id: groupIdOf(draft.members),
      members: draft.members,
      displayIndex: draft.displayIndex,
      top,
      height: draft.height,
      selected: draft.selected,
    })
  }
  if (failed < 0) return { kind: 'done', placed }
  if (buckets.length === 1) {
    const draft = drafts[0]
    return {
      kind: 'done',
      placed: [{
        id: groupIdOf(draft.members),
        members: draft.members,
        displayIndex: draft.displayIndex,
        top: 0,
        height: draft.height,
        selected: draft.selected,
      }],
    }
  }
  if (failed === 0) {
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
  const previous = placed.length > 0 ? placed[placed.length - 1] : null
  let minTop = 0
  let maxTop = axisHeight - height
  if (previous) {
    if (desired >= previous.desired - 1e-6) {
      minTop = Math.max(minTop, previous.top + previous.height + 8)
    } else {
      maxTop = Math.min(maxTop, previous.top - 8 - height)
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
