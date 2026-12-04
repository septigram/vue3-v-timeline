<!-- Copyright 2026 STUDIO Septigram -->
<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { timeToY } from './layout/axis'
import {
  columnCenter,
  leftDrawWidth,
  multilineContentWidth,
  slotRegionWidth,
  typeColumns,
} from './layout/columns'
import {
  boxesIntersect,
  layoutOnce,
  markerIntersectsAxis,
  spillBounds,
  spillOverlaps,
  takeGroup,
  nextDisplayIndex,
  resolveDisplayIndex,
  type ClusterEvent,
  type GroupMemory,
  type PlacedGroup,
} from './layout/cluster'
import { markerPath, placeMarkerOffsets, type MarkerDraft } from './layout/marker'
import { timelineKeys } from './interaction/keys'
import {
  centerOn,
  clampScrollRange,
  eventScrollBounds,
  expandScrollBounds,
  panRange,
  pinchZoomFactor,
  rangeFromThumb,
  SCROLLBAR_WIDTH,
  thumbGeometry,
  wheelZoomFactor,
  zoomRange,
} from './interaction/panZoom'
import { normalizeSelection, sameIdSet, selectionInInputOrder } from './interaction/selection'
import { resolveMarkerStyle, supportsCssColor, type ResolvedMarkerStyle } from './style/markerStyle'
import { formatEventTime, formatTick } from './time/format'
import { EventTimeline, canonicalTimeZone, parseRange } from './time/parse'
import {
  createScaleView,
  listBoundaries,
  selectScale,
  viewOnHeight,
  viewOnShowRange,
  type ScaleView,
} from './time/scale'
import type {
  Direction,
  MarkerStyle,
  TimeInput,
  TimelineEvent,
  TimelineInvalid,
  TimelineSlotProps,
} from './types'
import type { TimeRange } from './layout/axis'

const props = withDefaults(defineProps<{
  events?: TimelineEvent[]
  direction?: Direction
  markerStyles?: Record<string, MarkerStyle>
  selectable?: boolean
  multiline?: boolean
}>(), {
  events: () => [],
  direction: 'older-top',
  markerStyles: () => ({}),
  selectable: false,
  multiline: false,
})

const emit = defineEmits<{
  invalid: [payload: TimelineInvalid]
  click: [event: TimelineEvent]
  select: [events: TimelineEvent[]]
}>()

const rootEl = ref<HTMLElement | null>(null)
const initialRange = ref<{ startMs: number; endMs: number } | null>(null)
const axisEl = ref<HTMLElement | null>(null)
const slotsEl = ref<HTMLElement | null>(null)
const width = ref(0)
const axisHeight = ref(0)
const slotWidth = ref(0)
const timeZone = ref(Intl.DateTimeFormat().resolvedOptions().timeZone)
const view = ref<ScaleView>(createScaleView())
const placed = ref<PlacedGroup[]>([])
const measureItems = ref<ClusterEvent[]>([])
const eventsCache = new EventTimeline(timeZone.value)
const eventBounds = ref(eventScrollBounds(eventsCache.valid))
const emittedInvalid = new Set<string>()
let openTimer: ReturnType<typeof setTimeout> | undefined
const sources = new Map<string, { event: TimelineEvent; startMs: number; endMs: number }>()
const remembered = new Map<string, number>()
const measureRefs = new Map<string, HTMLElement>()
let previousGroups: GroupMemory[] = []
let layoutToken = 0
let resizeObserver: ResizeObserver | null = null

const SLOT_INSET = 30
const EVENT_BORDER = 1
const EVENT_PADDING_TOP = 4
const EVENT_LINE_HEIGHT = 16
const eventLinkDrop = EVENT_BORDER + EVENT_PADDING_TOP + EVENT_LINE_HEIGHT
const INDEX_FONT = 10
const INDEX_CHAR = 7
const INDEX_PAD_X = 3
const INDEX_PAD_Y = 2
const INDEX_AXIS_GAP = 8
const validEvents = ref<TimelineEvent[]>([])
const narrow = computed(() => width.value < 600)
const scaleWidth = computed(() => (narrow.value ? 56 : 72))
const markerX = computed(() => scaleWidth.value - 8)
const columns = computed(() => typeColumns(validEvents.value))
const columnOf = computed(() => {
  const map = new Map<string, number>()
  columns.value.forEach((type, index) => map.set(type, index))
  return map
})
const leftWidth = computed(() => leftDrawWidth(width.value, columns.value.length, props.multiline))
const slotRegion = computed(() => slotRegionWidth(width.value, leftWidth.value))
const slotContentWidth = computed(() => (
  props.multiline ? multilineContentWidth(slotRegion.value) : Math.max(slotWidth.value - SLOT_INSET, 1)
))
const slotLeft = computed(() => leftWidth.value + SLOT_INSET)
const gridColumns = computed(() => {
  if (!props.multiline) return `${scaleWidth.value}px minmax(0, 1fr) 12px`
  return `${leftWidth.value}px ${slotRegion.value}px 12px`
})
const selectionIds = ref<string[]>([])
const hoveredId = ref<string | null>(null)
const focusedId = ref<string | null>(null)
const forcedIds = new Set<string>()
let scrollToken = 0
let scrollFrame: number | null = null
const range = computed(() => view.value.range)
const scrollBounds = computed(() => {
  const core = eventBounds.value
  const current = range.value
  if (!core || !current || axisHeight.value <= 0) return core
  const edges = edgeRadii()
  return expandScrollBounds(core, current.endMs - current.startMs, axisHeight.value, edges.start, edges.end)
})
const plotWidth = computed(() => Math.max(0, width.value - SCROLLBAR_WIDTH))
const thumb = computed(() => {
  const current = range.value
  if (!current || axisHeight.value <= 0) return { top: 0, height: Math.max(axisHeight.value, 0) }
  return thumbGeometry(current, axisHeight.value, props.direction, scrollBounds.value)
})
const thumbNow = computed(() => {
  const travel = axisHeight.value - thumb.value.height
  if (travel <= 0) return 0
  return Math.round((thumb.value.top / travel) * 1000)
})
const selection = computed(() => view.value.selection)

const ticks = computed(() => {
  const current = range.value
  const scale = selection.value
  if (!current || !scale || axisHeight.value <= 0) return []
  const boundaries = listBoundaries(current.startMs, current.endMs, scale.unit, timeZone.value, scale.yearStep)
  return boundaries.map((ms, index) => ({
    ms,
    y: timeToY(ms, current, axisHeight.value, props.direction),
    label: formatTick(ms, scale.unit, timeZone.value, index === 0 ? undefined : boundaries[index - 1]),
  }))
})

const visibleGroups = computed(() => scene.value.groups)
const drawnMarkers = computed(() => scene.value.markers)

interface DrawnMarker {
  id: string
  type: string
  group: PlacedGroup
  selected: boolean
  startY: number
  endY: number
  top: number
  axisX: number
  cx: number
  rank: number
  path: string
  hitPath: string
  style: ResolvedMarkerStyle
}

const scene = computed(() => {
  const current = range.value
  const markers: DrawnMarker[] = []
  const groups: PlacedGroup[] = []
  if (!current || axisHeight.value <= 0) return { markers, groups }
  const yOf = (ms: number) => timeToY(ms, current, axisHeight.value, props.direction)
  const drafts: Array<MarkerDraft & {
    group: PlacedGroup
    startY: number
    endY: number
    style: ResolvedMarkerStyle
  }> = []
  for (const group of placed.value) {
    for (const member of group.members) {
      const style = markerStyle(member.id)
      const radius = style.size / 2
      const startY = yOf(member.startMs)
      const endY = yOf(member.endMs)
      drafts.push({
        id: member.id,
        startMs: member.startMs,
        order: member.index,
        top: Math.min(startY, endY),
        bottom: Math.max(startY, endY),
        radius,
        group,
        startY,
        endY,
        style,
      })
    }
  }
  const placements = placeMarkerOffsets(drafts)
  const viewport = { x: 0, y: 0, width: Math.max(width.value, 1), height: axisHeight.value }
  const visible = new Set<string>()
  for (let index = 0; index < drafts.length; index += 1) {
    const draft = drafts[index]
    const placement = placements[index]
    const selected = draft.id === draft.group.selected.id
    const source = sources.get(draft.id)
    const type = source?.event.type ?? ''
    const column = columnOf.value.get(type) ?? 0
    const axisX = props.multiline ? columnCenter(column, scaleWidth.value) : markerX.value
    const slot = {
      x: slotLeft.value,
      y: draft.group.top,
      width: slotContentWidth.value,
      height: Math.max(draft.group.height, 1),
    }
    if (boxesIntersect(slot, viewport)) visible.add(draft.group.id)
    if (!placement.draw && !selected) continue
    const cx = axisX + placement.offset
    const box = {
      x: cx - draft.radius,
      y: draft.top - draft.radius,
      width: draft.radius * 2,
      height: draft.bottom - draft.top + draft.radius * 2,
    }
    if (!boxesIntersect(box, viewport)) continue
    visible.add(draft.group.id)
    const hitRadius = draft.style.hitSize / 2
    const drawTop = clampMarkerY(draft.top, axisHeight.value, draft.radius)
    const drawBottom = clampMarkerY(draft.bottom, axisHeight.value, draft.radius)
    markers.push({
      id: draft.id,
      type,
      group: draft.group,
      selected,
      startY: draft.startY,
      endY: draft.endY,
      top: drawTop,
      axisX,
      cx,
      rank: placement.rank,
      path: markerPath(cx, drawTop, drawBottom, draft.radius),
      hitPath: markerPath(cx, drawTop, drawBottom, hitRadius),
      style: draft.style,
    })
  }
  markers.sort((left, right) => left.rank - right.rank)
  for (const group of placed.value) {
    if (visible.has(group.id)) groups.push(group)
  }
  return { markers, groups }
})

function rememberInitial(range: { startMs: number; endMs: number }): void {
  initialRange.value = { startMs: range.startMs, endMs: range.endMs }
}

function showRange(start: TimeInput, end: TimeInput): void {
  const next = parseRange(start, end, timeZone.value)
  stopScrollAnimation()
  view.value = viewOnShowRange(view.value, next, axisHeight.value, timeZone.value)
  rememberInitial(next)
  void relayout()
}

function setTimezone(nextZone: string): void {
  const canonical = canonicalTimeZone(nextZone)
  timeZone.value = canonical
  eventsCache.changeTimeZone(canonical, Date.now())
  const current = view.value.range
  view.value = {
    ...view.value,
    selection: current && axisHeight.value > 0
      ? selectScale(current.startMs, current.endMs, axisHeight.value, canonical)
      : null,
  }
  applySnapshot(false)
  armOpenEnds()
}

defineExpose({ showRange, setTimezone, setSelection, getSelection, getTimelineEvents, scrollTo })

function reinterpret(): void {
  eventsCache.replace(props.events, Date.now())
  applySnapshot(true)
  armOpenEnds()
}

function applySnapshot(resetInvalid: boolean): void {
  sources.clear()
  for (const item of eventsCache.valid) {
    sources.set(item.event.id, { event: item.event, startMs: item.startMs, endMs: item.endMs })
  }
  if (resetInvalid) emittedInvalid.clear()
  const current = new Set<string>()
  for (const item of eventsCache.invalid) {
    const key = `${item.index}\0${item.reason}\0${item.id ?? ''}`
    current.add(key)
    if (!emittedInvalid.has(key)) emit('invalid', item)
  }
  emittedInvalid.clear()
  for (const key of current) emittedInvalid.add(key)
  eventBounds.value = eventScrollBounds(eventsCache.valid)
  validEvents.value = eventsCache.valid.map((item) => item.event)
  syncSelection()
  syncFocus()
  void relayout()
}

function armOpenEnds(): void {
  if (openTimer !== undefined) clearTimeout(openTimer)
  openTimer = undefined
  const now = Date.now()
  const wake = eventsCache.nextWake(now)
  if (wake == null) return
  const delay = Math.min(Math.max(wake - now, 1), 2_147_483_647)
  openTimer = setTimeout(() => {
    openTimer = undefined
    const at = Date.now()
    const changed = eventsCache.refresh(at)
    if (changed) applySnapshot(false)
    armOpenEnds()
  }, delay)
}

function edgeRadii(): { start: number; end: number } {
  let minStart = Infinity
  let maxEnd = -Infinity
  for (const item of eventsCache.valid) {
    if (item.startMs < minStart) minStart = item.startMs
    if (item.endMs > maxEnd) maxEnd = item.endMs
  }
  let start = 0
  let end = 0
  for (const item of eventsCache.valid) {
    const radius = resolveMarkerStyle(props.markerStyles[item.event.type], supportsCssColor).size / 2
    if (item.startMs === minStart) start = Math.max(start, radius)
    if (item.endMs === maxEnd) end = Math.max(end, radius)
  }
  return { start, end }
}

function readGeometry(): void {
  const nextWidth = rootEl.value?.clientWidth ?? 0
  const nextHeight = axisEl.value?.clientHeight ?? 0
  const nextSlot = slotsEl.value?.clientWidth ?? 0
  const changed = nextWidth !== width.value || nextHeight !== axisHeight.value || nextSlot !== slotWidth.value
  width.value = nextWidth
  axisHeight.value = nextHeight
  slotWidth.value = nextSlot
  const before = view.value.range
  view.value = viewOnHeight(view.value, nextHeight, Date.now(), timeZone.value)
  if (!view.value.showRangeUsed && view.value.range && !initialRange.value) rememberInitial(view.value.range)
  const rangeChanged = before?.startMs !== view.value.range?.startMs || before?.endMs !== view.value.range?.endMs
  if (changed || rangeChanged || view.value.selection?.unit !== selectScale(
    view.value.range?.startMs ?? 0,
    view.value.range?.endMs ?? 0,
    nextHeight,
    timeZone.value,
  )?.unit) {
    void relayout()
  }
}

async function relayout(): Promise<void> {
  const token = ++layoutToken
  const current = view.value.range
  const height = axisHeight.value
  if (!current || height <= 0) {
    placed.value = []
    measureItems.value = []
    return
  }
  const yOf = (ms: number) => timeToY(ms, current, height, props.direction)
  const candidates: ClusterEvent[] = eventsCache.valid
    .filter((item) => {
      const radius = resolveMarkerStyle(props.markerStyles[item.event.type], supportsCssColor).size / 2
      return markerIntersectsAxis(item.startMs, item.endMs, yOf, radius, height)
    })
    .map((item) => ({ id: item.event.id, index: item.index, startMs: item.startMs, endMs: item.endMs }))
  const sorted = [...candidates].sort((left, right) => left.startMs - right.startMs || left.index - right.index)
  let buckets: ClusterEvent[][] = []
  let cursor = 0
  while (cursor < sorted.length) {
    const leader = sorted[cursor]
    measureItems.value = [leader]
    await nextTick()
    if (token !== layoutToken) return
    const step = takeGroup(sorted, cursor, yOf, measureRefs.get(leader.id)?.offsetHeight ?? 0)
    buckets.push(step.members)
    cursor = step.next
  }
  const initial = buckets.length
  for (let attempt = 0; attempt <= initial; attempt += 1) {
    measureItems.value = buckets.map((members) => {
    const index = shownIndex(members.map((member) => member.id))
      return members[Math.min(members.length, Math.max(1, index)) - 1]
    })
    await nextTick()
    if (token !== layoutToken) return
    const heightOf = (event: ClusterEvent) => measureRefs.get(event.id)?.offsetHeight ?? 0
    const step = layoutOnce(
      buckets,
      yOf,
      heightOf,
      height,
      (memberIds) => shownIndex(memberIds),
    )
    if (step.kind === 'done') {
      if (token !== layoutToken) return
      const spilled = await fillBlanks(step.placed, height, token)
      if (spilled == null || token !== layoutToken) return
      commit(spilled)
      return
    }
    buckets = step.buckets
  }
}

async function fillBlanks(
  placedGroups: PlacedGroup[],
  axisHeight: number,
  token: number,
): Promise<PlacedGroup[] | null> {
  const heights = new Map<string, number>()
  const ordered = [...placedGroups].sort((left, right) => left.top - right.top)
  for (const group of ordered) {
    const bounds = spillBounds(group, placedGroups, axisHeight)
    if (bounds == null) continue
    let cursor = bounds.cursor
    for (const member of group.members) {
      if (member.id === group.selected.id) continue
      measureItems.value = [member]
      await nextTick()
      if (token !== layoutToken) return null
      const height = measureRefs.get(member.id)?.offsetHeight ?? 0
      heights.set(member.id, height)
      if (!(height > 0 && cursor + height <= bounds.limit + 1e-6)) break
      cursor += height + 8
    }
  }
  return spillOverlaps(
    placedGroups,
    (event) => heights.get(event.id) ?? Number.POSITIVE_INFINITY,
    axisHeight,
  )
}

function commit(groups: PlacedGroup[]): void {
  previousGroups = groups.map((group) => ({
    id: group.id,
    memberIds: group.members.map((member) => member.id),
    displayIndex: group.displayIndex,
  }))
  for (const group of previousGroups) remembered.set(group.id, group.displayIndex)
  for (const group of groups) forcedIds.delete(group.selected.id)
  placed.value = groups
  measureItems.value = []
}

function clampMarkerY(y: number, axisHeight: number, radius: number): number {
  const pad = radius + 2
  return Math.min(axisHeight + pad, Math.max(-pad, y))
}

function markerStyle(id: string) {
  const source = sources.get(id)
  return resolveMarkerStyle(source ? props.markerStyles[source.event.type] : undefined, supportsCssColor)
}

function indexLabel(marker: DrawnMarker): string {
  return `${marker.group.displayIndex}/${marker.group.members.length}`
}

function indexBox(marker: DrawnMarker): { x: number; y: number; width: number; height: number; textX: number } {
  const width = indexLabel(marker).length * INDEX_CHAR + INDEX_PAD_X * 2
  const height = INDEX_FONT + INDEX_PAD_Y * 2
  const right = marker.axisX - INDEX_AXIS_GAP
  return {
    x: right - width,
    y: marker.startY - height / 2,
    width,
    height,
    textX: right - INDEX_PAD_X,
  }
}

function slotProps(id: string, displayIndex: number, total: number): TimelineSlotProps | null {
  const source = sources.get(id)
  if (!source) return null
  return {
    event: source.event,
    formattedStart: formatEventTime(source.startMs, source.event.granularity, timeZone.value),
    formattedEnd: formatEventTime(source.endMs, source.event.granularity, timeZone.value),
    displayIndex,
    total,
  }
}

function measureProps(event: ClusterEvent): TimelineSlotProps | null {
  const index = resolveDisplayIndex([event.id], previousGroups, remembered)
  return slotProps(event.id, index, 1)
}

function bindMeasure(id: string, element: Element | null): void {
  if (element instanceof HTMLElement) measureRefs.set(id, element)
  else measureRefs.delete(id)
}

function emitClick(id: string): void {
  const source = sources.get(id)
  if (!source) return
  emit('click', source.event)
}

function onMarkerClick(marker: DrawnMarker): void {
  emitClick(marker.id)
  const group = marker.group
  if (group.members.length < 2) {
    if (props.selectable) replaceSelection(marker.id)
    return
  }
  const front = marker.id === group.selected.id
  const index = front
    ? nextDisplayIndex(group.displayIndex, group.members.length)
    : group.members.findIndex((member) => member.id === marker.id) + 1
  const target = group.members[index - 1]
  if (!target || index < 1) return
  for (const member of group.members) forcedIds.delete(member.id)
  remembered.set(group.id, index)
  if (props.selectable) replaceSelection(target.id)
  void relayout()
}

function applyRange(next: { startMs: number; endMs: number }): void {
  stopScrollAnimation()
  commitRange(next)
}

function commitRange(next: TimeRange): void {
  view.value = {
    ...view.value,
    range: next,
    selection: selectScale(next.startMs, next.endMs, axisHeight.value, timeZone.value),
    initialized: true,
  }
  void relayout()
}

function stopScrollAnimation(): void {
  scrollToken += 1
  if (scrollFrame != null) cancelAnimationFrame(scrollFrame)
  scrollFrame = null
}

function shownIndex(memberIds: readonly string[]): number {
  const forced = memberIds.filter((id) => forcedIds.has(id))
  if (forced.length > 0) return memberIds.indexOf(forced[forced.length - 1]) + 1
  return resolveDisplayIndex(memberIds, previousGroups, remembered)
}

function validIdSet(): Set<string> {
  return new Set(eventsCache.valid.map((item) => item.event.id))
}

function getSelection(): TimelineEvent[] {
  return selectionInInputOrder(props.events, selectionIds.value).filter((event) => validIdSet().has(event.id))
}

function getTimelineEvents(): TimelineEvent[] {
  return props.events
}

function syncSelection(): void {
  const valid = validIdSet()
  const next = selectionIds.value.filter((id) => valid.has(id))
  if (sameIdSet(selectionIds.value, next)) return
  selectionIds.value = next
  emit('select', getSelection())
}

function syncFocus(): void {
  for (const id of forcedIds) {
    if (!sources.has(id)) forcedIds.delete(id)
  }
  if (!focusedId.value || sources.has(focusedId.value)) return
  focusedId.value = null
  rootEl.value?.blur()
}

function publishSelection(next: string[], reveal: boolean): void {
  const before = selectionIds.value
  if (sameIdSet(before, next)) return
  const previous = new Set(before)
  selectionIds.value = next
  emit('select', getSelection())
  if (reveal) revealSelection(previous, next)
}

function revealSelection(previous: ReadonlySet<string>, next: readonly string[]): void {
  const added = next.filter((id) => !previous.has(id))
  if (added.length === 0) return
  let changed = false
  for (const group of placed.value) {
    const hidden = added.some((id) => id !== group.selected.id && group.members.some((member) => member.id === id))
    if (!hidden) continue
    let latest = ''
    for (const id of next) {
      if (group.members.some((member) => member.id === id)) latest = id
    }
    const index = group.members.findIndex((member) => member.id === latest) + 1
    if (index > 0 && remembered.get(group.id) !== index) {
      remembered.set(group.id, index)
      changed = true
    }
  }
  if (changed) void relayout()
}

function setSelection(requested: TimelineEvent[]): void {
  if (!props.selectable) return
  const next = normalizeSelection(props.events, requested, validIdSet()).map((event) => event.id)
  publishSelection(next, true)
}

function replaceSelection(id: string): void {
  publishSelection([id], true)
}

function toggleSelection(id: string, reveal: boolean): void {
  const next = selectionIds.value.slice()
  const index = next.indexOf(id)
  if (index >= 0) next.splice(index, 1)
  else next.push(id)
  publishSelection(next, reveal)
}

function scrollTo(event: TimelineEvent, delay?: number): void {
  const listed = props.events.some((item) => item.id === event.id)
  const resolved = eventsCache.valid.find((item) => item.event.id === event.id)
  const current = view.value.range
  if (!listed || !resolved || !current) return
  stopScrollAnimation()
  forcedIds.add(event.id)
  const target = centerOn(resolved.startMs, current)
  const animate = typeof delay === 'number' && Number.isFinite(delay) && delay > 0
  if (!animate) {
    commitRange(target)
    return
  }
  const from = { startMs: current.startMs, endMs: current.endMs }
  const token = scrollToken
  const started = performance.now()
  const duration = delay * 1000
  const step = (now: number): void => {
    if (token !== scrollToken) return
    const ratio = Math.min(1, (now - started) / duration)
    commitRange({
      startMs: from.startMs + (target.startMs - from.startMs) * ratio,
      endMs: from.endMs + (target.endMs - from.endMs) * ratio,
    })
    if (ratio < 1) scrollFrame = requestAnimationFrame(step)
    else scrollFrame = null
  }
  scrollFrame = requestAnimationFrame(step)
}

function categoryToken(type: string, title = false): string {
  const escaped = typeof CSS !== 'undefined' && typeof CSS.escape === 'function' ? CSS.escape(type) : type
  return `v-timeline__category-${escaped}${title ? '-title' : ''}`
}

function markerState(id: string): string[] {
  const classes: string[] = []
  if (selectionIds.value.includes(id)) classes.push('v-timeline__selected')
  if (focusedId.value === id) classes.push('v-timeline__focused')
  if (hoveredId.value === id) classes.push('v-timeline__hovered')
  return classes
}

function frameClasses(group: PlacedGroup): string[] {
  const id = group.selected.id
  const type = sources.get(id)?.event.type ?? ''
  return [categoryToken(type), ...markerState(id)]
}

function markerClasses(marker: DrawnMarker): string[] {
  return [categoryToken(marker.type), ...markerState(marker.id)]
}

function linkClasses(marker: DrawnMarker): string[] {
  if (!marker.selected) return []
  return [categoryToken(marker.type), ...markerState(marker.id)]
}

function titleStyle(type: string, index: number): { left: string; color: string } {
  return {
    left: `${columnCenter(index, scaleWidth.value)}px`,
    color: resolveMarkerStyle(props.markerStyles[type], supportsCssColor).lineColor,
  }
}

function onHoverStart(id: string): void {
  hoveredId.value = id
}

function onHoverEnd(id: string, event: PointerEvent): void {
  const next = event.relatedTarget
  if (next instanceof Element) {
    const owner = next.closest('[data-event-id]')
    if (owner?.getAttribute('data-event-id') === id) return
  }
  if (hoveredId.value === id) hoveredId.value = null
}

function onFrameClick(id: string, event: MouseEvent): void {
  emitClick(id)
  if (!props.selectable) return
  if (event.ctrlKey) toggleSelection(id, true)
  else replaceSelection(id)
}

function focusOrder(): string[] {
  const current = view.value.range
  if (!current || axisHeight.value <= 0) return []
  return eventsCache.valid
    .map((item) => ({
      id: item.event.id,
      y: timeToY(item.startMs, current, axisHeight.value, props.direction),
      index: item.index,
    }))
    .sort((left, right) => left.y - right.y || left.index - right.index)
    .map((item) => item.id)
}

function focusEvent(id: string): void {
  focusedId.value = id
  const source = sources.get(id)
  const current = view.value.range
  if (!source || !current || axisHeight.value <= 0) return
  const y = timeToY(source.startMs, current, axisHeight.value, props.direction)
  const group = placed.value.find((item) => item.members.some((member) => member.id === id))
  if (group && group.selected.id !== id) {
    const index = group.members.findIndex((member) => member.id === id) + 1
    remembered.set(group.id, index)
    void relayout()
  }
  if (y < 0 || y >= axisHeight.value) scrollTo(source.event)
}

function moveFocus(step: number): void {
  const order = focusOrder()
  const current = focusedId.value
  if (!current) {
    if (step < 0 || order.length === 0) {
      focusedId.value = null
      rootEl.value?.blur()
      return
    }
    focusEvent(order[0])
    return
  }
  const index = order.indexOf(current)
  const next = index + step
  if (index < 0 || next < 0 || next >= order.length) {
    focusedId.value = null
    rootEl.value?.blur()
    return
  }
  focusEvent(order[next])
}

function onKeydown(event: KeyboardEvent): void {
  if (document.activeElement !== rootEl.value) return
  if (event.key === timelineKeys.pageDown || event.key === timelineKeys.pageUp) {
    event.preventDefault()
    const current = view.value.range
    if (!current || axisHeight.value <= 0) return
    if (event.shiftKey) {
      const factor = event.key === timelineKeys.pageUp ? 1 / rangeStep : rangeStep
      applyRange(zoomRange(current, axisHeight.value / 2, axisHeight.value, factor, props.direction))
      return
    }
    const delta = event.key === timelineKeys.pageDown ? axisHeight.value / 2 : -axisHeight.value / 2
    applyRange(panRange(current, delta, axisHeight.value, props.direction))
    return
  }
  if (event.key === timelineKeys.tab) {
    event.preventDefault()
    moveFocus(event.shiftKey ? -1 : 1)
    return
  }
  if (event.key === timelineKeys.space) {
    event.preventDefault()
    if (props.selectable && focusedId.value) toggleSelection(focusedId.value, false)
  }
}

const rangeStep = Math.sqrt(2)

function scaleRange(factor: number): void {
  const current = view.value.range
  if (!current || axisHeight.value <= 0) return
  applyRange(zoomRange(current, axisHeight.value / 2, axisHeight.value, factor, props.direction))
}

function showInitialRange(): void {
  if (!initialRange.value) return
  applyRange({ startMs: initialRange.value.startMs, endMs: initialRange.value.endMs })
}

function onScrollPointerDown(event: PointerEvent): void {
  const track = event.currentTarget
  if (!(track instanceof HTMLElement)) return
  const current = view.value.range
  const rect = track.getBoundingClientRect()
  const trackHeight = rect.height > 0 ? rect.height : axisHeight.value
  if (!current || trackHeight <= 0) return
  const y = event.clientY - rect.top
  const bounds = scrollBounds.value
  const geo = thumbGeometry(current, trackHeight, props.direction, bounds)
  if (y < geo.top || y > geo.top + geo.height) {
    const panned = panRange(current, y < geo.top ? -trackHeight : trackHeight, trackHeight, props.direction)
    const next = clampScrollRange(panned, bounds)
    if (next) applyRange(next)
    return
  }
  const grab = y - geo.top
  const span = current.endMs - current.startMs
  const move = (ev: PointerEvent): void => {
    if (ev.pointerId !== event.pointerId) return
    const nextRect = track.getBoundingClientRect()
    const nextY = ev.clientY - nextRect.top
    const next = rangeFromThumb(nextY - grab, geo.height, trackHeight, span, props.direction, bounds)
    if (next) applyRange(next)
  }
  const end = (ev: PointerEvent): void => {
    if (ev.pointerId !== event.pointerId) return
    track.removeEventListener('pointermove', move)
    track.removeEventListener('pointerup', end)
    track.removeEventListener('pointercancel', end)
  }
  try {
    track.setPointerCapture(event.pointerId)
  } catch {
    // ポインタ ID を掴めない環境では、要素に届く move で追う。
  }
  track.addEventListener('pointermove', move)
  track.addEventListener('pointerup', end)
  track.addEventListener('pointercancel', end)
}

function onWheel(event: WheelEvent): void {
  event.preventDefault()
  const current = view.value.range
  if (!current || axisHeight.value <= 0 || !axisEl.value) return
  const rect = axisEl.value.getBoundingClientRect()
  const y = event.clientY - rect.top
  if (event.ctrlKey) {
    applyRange(zoomRange(current, y, axisHeight.value, wheelZoomFactor(event.deltaY), props.direction))
  } else {
    applyRange(panRange(current, event.deltaY, axisHeight.value, props.direction))
  }
}

interface PointerPoint {
  x: number
  y: number
  type: string
}

const pointers = new Map<number, PointerPoint>()
let swipeY = 0
let pinch: { distance: number; range: { startMs: number; endMs: number }; midY: number } | null = null

function touchPoints(): PointerPoint[] {
  return [...pointers.values()].filter((point) => point.type === 'touch')
}

function onPointerDown(event: PointerEvent): void {
  if (event.pointerType !== 'touch') return
  pointers.set(event.pointerId, { x: event.clientX, y: event.clientY, type: event.pointerType })
  const touches = touchPoints()
  if (touches.length >= 2 && view.value.range) {
    pinch = {
      distance: Math.hypot(touches[0].x - touches[1].x, touches[0].y - touches[1].y),
      range: { ...view.value.range },
      midY: pointerY((touches[0].y + touches[1].y) / 2),
    }
    return
  }
  pinch = null
  swipeY = event.clientY
}

function onPointerMove(event: PointerEvent): void {
  if (!pointers.has(event.pointerId)) return
  pointers.set(event.pointerId, { x: event.clientX, y: event.clientY, type: event.pointerType })
  const touches = touchPoints()
  if (touches.length > 2) return
  if (touches.length === 2) {
    event.preventDefault()
    if (!pinch || pinch.distance <= 0 || axisHeight.value <= 0) return
    const distance = Math.hypot(touches[0].x - touches[1].x, touches[0].y - touches[1].y)
    if (distance <= 0) return
    applyRange(zoomRange(
      pinch.range,
      pinch.midY,
      axisHeight.value,
      pinchZoomFactor(pinch.distance, distance),
      props.direction,
    ))
    return
  }
  if (touches.length === 1 && view.value.range && axisHeight.value > 0) {
    event.preventDefault()
    const movedDown = event.clientY - swipeY
    swipeY = event.clientY
    applyRange(panRange(view.value.range, -movedDown, axisHeight.value, props.direction))
  }
}

function onPointerUp(event: PointerEvent): void {
  pointers.delete(event.pointerId)
  if (touchPoints().length < 2) pinch = null
}

function pointerY(clientY: number): number {
  const rect = axisEl.value?.getBoundingClientRect()
  return clientY - (rect?.top ?? 0)
}

function groupProps(group: PlacedGroup): TimelineSlotProps | null {
  return slotProps(group.selected.id, group.displayIndex, group.members.length)
}

watch(() => props.events, () => reinterpret(), { deep: true, immediate: true })
watch(() => props.direction, () => { void relayout() })

onMounted(() => {
  const root = rootEl.value
  if (!root) return
  root.addEventListener('wheel', onWheel, { passive: false })
  root.addEventListener('pointerdown', onPointerDown)
  root.addEventListener('pointermove', onPointerMove, { passive: false })
  root.addEventListener('pointerup', onPointerUp)
  root.addEventListener('pointercancel', onPointerUp)
  resizeObserver = new ResizeObserver(() => readGeometry())
  resizeObserver.observe(root)
  if (axisEl.value) resizeObserver.observe(axisEl.value)
  if (slotsEl.value) resizeObserver.observe(slotsEl.value)
  readGeometry()
})

onBeforeUnmount(() => {
  if (openTimer !== undefined) clearTimeout(openTimer)
  openTimer = undefined
  stopScrollAnimation()
  const root = rootEl.value
  root?.removeEventListener('wheel', onWheel)
  root?.removeEventListener('pointerdown', onPointerDown)
  root?.removeEventListener('pointermove', onPointerMove)
  root?.removeEventListener('pointerup', onPointerUp)
  root?.removeEventListener('pointercancel', onPointerUp)
  resizeObserver?.disconnect()
})
</script>

<template>
  <div
    ref="rootEl"
    class="v-timeline"
    :class="narrow ? 'v-timeline--narrow' : 'v-timeline--wide'"
    tabindex="0"
    :data-start="range?.startMs"
    :data-end="range?.endMs"
    :data-timezone="timeZone"
    :style="{ overflowX: 'hidden', touchAction: 'none', height: '100%', gridTemplateColumns: gridColumns }"
    @keydown="onKeydown"
  >
    <div class="v-timeline__range" @pointerdown.stop>
      <button type="button" aria-label="表示範囲を拡大" @click="scaleRange(rangeStep)">ー</button>
      <button type="button" aria-label="初期表示範囲" @click="showInitialRange">▢</button>
      <button type="button" aria-label="表示範囲を縮小" @click="scaleRange(1 / rangeStep)">＋</button>
    </div>
    <div
      ref="axisEl"
      class="v-timeline__axis-host"
      :style="{ width: `${leftWidth}px`, gridColumn: '1', gridRow: '1' }"
    />
    <div ref="slotsEl" class="v-timeline__slots">
      <div
        v-for="group in visibleGroups"
        :key="group.id"
        class="v-timeline__slot v-timeline__event"
        :class="frameClasses(group)"
        :data-event-id="group.selected.id"
        :style="{ top: `${group.top}px`, left: `${SLOT_INSET}px` }"
        @click="onFrameClick(group.selected.id, $event)"
        @pointerenter="onHoverStart(group.selected.id)"
        @pointerleave="onHoverEnd(group.selected.id, $event)"
      >
        <slot v-bind="groupProps(group) ?? undefined" />
      </div>
    </div>
    <div
      class="v-timeline__scrollbar"
      role="scrollbar"
      aria-orientation="vertical"
      aria-label="表示位置"
      :aria-valuemin="0"
      :aria-valuemax="1000"
      :aria-valuenow="thumbNow"
      @pointerdown.stop.prevent="onScrollPointerDown"
    >
      <div
        class="v-timeline__scrollbar-thumb"
        :style="{ top: `${thumb.top}px`, height: `${thumb.height}px` }"
      />
    </div>
    <svg
      v-if="range && selection && axisHeight > 0"
      class="v-timeline__axis"
      :width="plotWidth"
      :height="axisHeight"
      :viewBox="`0 0 ${Math.max(plotWidth, 1)} ${axisHeight}`"
    >
      <template v-if="!multiline">
        <line
          :x1="markerX"
          y1="0"
          :x2="markerX"
          :y2="axisHeight"
          stroke="#94a3b8"
          stroke-width="4"
        />
      </template>
      <template v-else>
        <line
          v-for="(type, index) in columns"
          :key="type"
          :x1="columnCenter(index, scaleWidth)"
          y1="0"
          :x2="columnCenter(index, scaleWidth)"
          :y2="axisHeight"
          stroke="#94a3b8"
          stroke-width="4"
        />
      </template>
      <g v-for="tick in ticks" :key="tick.ms">
        <text
          :x="markerX - 8"
          :y="tick.y"
          text-anchor="end"
          dominant-baseline="central"
          font-size="10"
          fill="#334155"
        >{{ tick.label }}</text>
      </g>
      <template v-for="marker in drawnMarkers" :key="`${marker.id}-links`">
        <template v-if="marker.selected">
          <line
            class="v-timeline__link"
            :class="linkClasses(marker)"
            :data-event-id="marker.id"
            :x1="marker.cx"
            :y1="marker.top"
            :x2="slotLeft"
            :y2="marker.group.top + eventLinkDrop"
            :stroke="marker.style.lineColor"
            stroke-width="1"
            :stroke-dasharray="marker.style.strokeDasharray"
          />
        </template>
      </template>
      <g v-for="marker in drawnMarkers" :key="marker.id" class="v-timeline__pin">
        <path
          class="v-timeline__marker"
          :class="markerClasses(marker)"
          :data-event-id="marker.id"
          data-role="start"
          :data-rank="marker.rank"
          :d="marker.path"
          :style="{ '--v-timeline-fill': marker.style.fillColor }"
          :stroke="marker.style.lineColor"
          stroke-width="1"
          stroke-linejoin="round"
          :stroke-dasharray="marker.style.strokeDasharray"
        />
        <path
          class="v-timeline__hit"
          :data-event-id="marker.id"
          data-role="start"
          :d="marker.hitPath"
          fill="transparent"
          @pointerenter="onHoverStart(marker.id)"
          @pointerleave="onHoverEnd(marker.id, $event)"
          @click="onMarkerClick(marker)"
        />
      </g>
      <g v-for="marker in drawnMarkers" :key="`${marker.id}-index`">
        <template v-if="marker.selected && marker.group.members.length >= 2">
          <rect
            class="v-timeline__index-bg"
            :x="indexBox(marker).x"
            :y="indexBox(marker).y"
            :width="indexBox(marker).width"
            :height="indexBox(marker).height"
            fill="#fff"
          />
          <text
            class="v-timeline__index"
            :x="indexBox(marker).textX"
            :y="marker.startY"
            text-anchor="end"
            dominant-baseline="central"
            font-size="10"
            :fill="marker.style.lineColor"
          >{{ indexLabel(marker) }}</text>
        </template>
      </g>
    </svg>
    <div v-if="multiline" class="v-timeline__titles">
      <div
        v-for="(type, index) in columns"
        :key="type"
        class="v-timeline__title"
        :class="categoryToken(type, true)"
        :style="titleStyle(type, index)"
      >{{ type }}</div>
    </div>
    <div class="v-timeline__measure" :style="{ width: `${slotContentWidth}px` }">
      <div
        v-for="item in measureItems"
        :key="item.id"
        :ref="(element) => bindMeasure(item.id, element as Element | null)"
        class="v-timeline__measure-item v-timeline__event"
      >
        <slot v-bind="measureProps(item) ?? undefined" />
      </div>
    </div>
  </div>
</template>

<style scoped>
.v-timeline {
  height: 100%;
  min-height: 0;
  min-width: 0;
  overflow-x: hidden;
  touch-action: none;
  display: grid;
  grid-template-rows: minmax(0, 1fr);
  position: relative;
  box-sizing: border-box;
}

.v-timeline--narrow {
  grid-template-columns: 56px minmax(0, 1fr) 12px;
}

.v-timeline--wide {
  grid-template-columns: 72px minmax(0, 1fr) 12px;
}

.v-timeline__range {
  position: absolute;
  top: 8px;
  right: 20px;
  z-index: 2;
  display: flex;
  gap: 6px;
}

.v-timeline__scrollbar {
  grid-column: 3;
  grid-row: 1;
  position: relative;
  min-height: 0;
  background: #e2e8f0;
  touch-action: none;
}

.v-timeline__scrollbar-thumb {
  position: absolute;
  left: 0;
  right: 0;
  background: #64748b;
  border-radius: 6px;
}

.v-timeline__range button {
  width: 32px;
  height: 32px;
  margin: 0;
  padding: 0;
  border: 1px solid #94a3b8;
  border-radius: 50%;
  background: #fff;
  color: #0f172a;
  font-size: 16px;
  line-height: 30px;
  text-align: center;
  cursor: pointer;
  transition: background-color 180ms ease, border-color 180ms ease;
}

.v-timeline__range button:hover {
  background-color: #e0f2fe;
  border-color: #7dd3fc;
}

.v-timeline__axis-host {
  grid-column: 1;
  grid-row: 1;
  min-height: 0;
}

.v-timeline__slots {
  grid-column: 2;
  grid-row: 1;
  position: relative;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
}

.v-timeline__slot {
  position: absolute;
  left: 30px;
  right: 0;
  cursor: pointer;
}

.v-timeline__event {
  box-sizing: border-box;
  border: 1px solid #94a3b8;
  border-radius: 8px;
  background: #fff;
  padding: 4px 8px;
  line-height: 16px;
  transition: background-color 180ms ease, border-color 180ms ease;
}

.v-timeline__event.v-timeline__hovered {
  background-color: #e0f2fe;
  border-color: #7dd3fc;
}

.v-timeline__event.v-timeline__focused {
  border-color: blue;
}

.v-timeline__axis {
  grid-column: 1 / 3;
  grid-row: 1;
  width: 100%;
  height: 100%;
  overflow: visible;
  pointer-events: none;
}

.v-timeline__marker {
  fill: var(--v-timeline-fill, #fff);
  transition: fill 180ms ease, stroke 180ms ease;
}

.v-timeline__marker.v-timeline__hovered {
  fill: #e0f2fe;
}

.v-timeline__marker.v-timeline__focused,
.v-timeline__link.v-timeline__focused {
  stroke: blue;
}

.v-timeline__link {
  transition: stroke 180ms ease;
}

.v-timeline__hit {
  pointer-events: all;
  cursor: pointer;
}

@media (prefers-reduced-motion: reduce) {
  .v-timeline__range button,
  .v-timeline__event,
  .v-timeline__marker,
  .v-timeline__link {
    transition: none;
  }
}

.v-timeline__index,
.v-timeline__index-bg {
  pointer-events: none;
}

.v-timeline__titles {
  position: absolute;
  top: 0;
  left: 0;
  z-index: 1;
}

.v-timeline__title {
  position: absolute;
  top: 0;
  background: #fff;
  font-size: 10px;
  line-height: 12px;
  transform: translateY(-50%) rotate(90deg);
  transform-origin: left center;
  pointer-events: none;
  white-space: nowrap;
}

.v-timeline__measure {
  position: absolute;
  visibility: hidden;
  pointer-events: none;
  left: 0;
  top: 0;
}

.v-timeline__measure-item {
  box-sizing: border-box;
}
</style>
