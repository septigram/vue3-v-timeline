<!-- Copyright 2026 STUDIO Septigram -->
<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { timeToY } from './layout/axis'
import {
  boxesIntersect,
  formGroups,
  inTimeWindow,
  layoutOnce,
  nextDisplayIndex,
  resolveDisplayIndex,
  type ClusterEvent,
  type GroupMemory,
  type PlacedGroup,
} from './layout/cluster'
import { markerPath, placeMarkerOffsets, type MarkerDraft } from './layout/marker'
import { panRange, pinchZoomFactor, wheelZoomFactor, zoomRange } from './interaction/panZoom'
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

const props = withDefaults(defineProps<{
  events?: TimelineEvent[]
  direction?: Direction
  markerStyles?: Record<string, MarkerStyle>
}>(), {
  events: () => [],
  direction: 'older-top',
  markerStyles: () => ({}),
})

const emit = defineEmits<{
  invalid: [payload: TimelineInvalid]
  click: [event: TimelineEvent]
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
const narrow = computed(() => width.value < 600)
const scaleWidth = computed(() => (narrow.value ? 56 : 72))
const markerX = computed(() => scaleWidth.value - 8)
const slotContentWidth = computed(() => Math.max(slotWidth.value - SLOT_INSET, 1))
const slotLeft = computed(() => scaleWidth.value + SLOT_INSET)
const range = computed(() => view.value.range)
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
  group: PlacedGroup
  selected: boolean
  startY: number
  endY: number
  top: number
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
    const slot = {
      x: slotLeft.value,
      y: draft.group.top,
      width: slotContentWidth.value,
      height: Math.max(draft.group.height, 1),
    }
    if (boxesIntersect(slot, viewport)) visible.add(draft.group.id)
    if (!placement.draw && !selected) continue
    const cx = markerX.value + placement.offset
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
      group: draft.group,
      selected,
      startY: draft.startY,
      endY: draft.endY,
      top: drawTop,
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
  view.value = viewOnShowRange(view.value, next, axisHeight.value, timeZone.value)
  rememberInitial(next)
  void relayout()
}

function setTimezone(nextZone: string): void {
  const canonical = canonicalTimeZone(nextZone)
  timeZone.value = canonical
  eventsCache.changeTimeZone(canonical)
  const current = view.value.range
  view.value = {
    ...view.value,
    selection: current && axisHeight.value > 0
      ? selectScale(current.startMs, current.endMs, axisHeight.value, canonical)
      : null,
  }
  void relayout()
}

defineExpose({ showRange, setTimezone })

function reinterpret(): void {
  const invalid = eventsCache.replace(props.events)
  sources.clear()
  for (const item of eventsCache.valid) {
    sources.set(item.event.id, { event: item.event, startMs: item.startMs, endMs: item.endMs })
  }
  for (const item of invalid) emit('invalid', item)
  void relayout()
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
  const candidates: ClusterEvent[] = eventsCache.valid
    .filter((item) => inTimeWindow(item.startMs, item.endMs, current.startMs, current.endMs))
    .map((item) => ({ id: item.event.id, index: item.index, startMs: item.startMs, endMs: item.endMs }))
  const yOf = (ms: number) => timeToY(ms, current, height, props.direction)
  let buckets = formGroups(candidates, yOf)
  const initial = buckets.length
  for (let attempt = 0; attempt <= initial; attempt += 1) {
    measureItems.value = buckets.map((members) => {
      const index = resolveDisplayIndex(members.map((member) => member.id), previousGroups, remembered)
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
      (memberIds) => resolveDisplayIndex(memberIds, previousGroups, remembered),
    )
    if (step.kind === 'done') {
      if (token !== layoutToken) return
      commit(step.placed)
      return
    }
    buckets = step.buckets
  }
}

function commit(groups: PlacedGroup[]): void {
  previousGroups = groups.map((group) => ({
    id: group.id,
    memberIds: group.members.map((member) => member.id),
    displayIndex: group.displayIndex,
  }))
  for (const group of previousGroups) remembered.set(group.id, group.displayIndex)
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
  const right = markerX.value - INDEX_AXIS_GAP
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
  cycle(marker.group)
}

function cycle(group: PlacedGroup): void {
  if (group.members.length < 2) return
  const next = nextDisplayIndex(group.displayIndex, group.members.length)
  remembered.set(group.id, next)
  void relayout()
}

function applyRange(next: { startMs: number; endMs: number }): void {
  view.value = {
    ...view.value,
    range: next,
    selection: selectScale(next.startMs, next.endMs, axisHeight.value, timeZone.value),
    initialized: true,
  }
  void relayout()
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
    :data-start="range?.startMs"
    :data-end="range?.endMs"
    :data-timezone="timeZone"
    style="overflow-x: hidden; touch-action: none; height: 100%"
  >
    <div class="v-timeline__range" @pointerdown.stop>
      <button type="button" aria-label="表示範囲を拡大" @click="scaleRange(rangeStep)">ー</button>
      <button type="button" aria-label="初期表示範囲" @click="showInitialRange">▢</button>
      <button type="button" aria-label="表示範囲を縮小" @click="scaleRange(1 / rangeStep)">＋</button>
    </div>
    <div
      ref="axisEl"
      class="v-timeline__axis-host"
      :style="{ width: `${scaleWidth}px`, gridColumn: '1', gridRow: '1' }"
    />
    <div ref="slotsEl" class="v-timeline__slots">
      <div
        v-for="group in visibleGroups"
        :key="group.id"
        class="v-timeline__slot v-timeline__event"
        :data-event-id="group.selected.id"
        :style="{ top: `${group.top}px`, left: `${SLOT_INSET}px` }"
        @click="emitClick(group.selected.id)"
      >
        <slot v-bind="groupProps(group) ?? undefined" />
      </div>
    </div>
    <svg
      v-if="range && selection && axisHeight > 0"
      class="v-timeline__axis"
      :width="width"
      :height="axisHeight"
      :viewBox="`0 0 ${Math.max(width, 1)} ${axisHeight}`"
    >
      <line
        :x1="markerX"
        y1="0"
        :x2="markerX"
        :y2="axisHeight"
        stroke="#94a3b8"
        stroke-width="4"
      />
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
      <g v-for="marker in drawnMarkers" :key="marker.id">
        <path
          class="v-timeline__marker"
          :data-event-id="marker.id"
          data-role="start"
          :data-rank="marker.rank"
          :d="marker.path"
          :fill="marker.style.fillColor"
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
  grid-template-columns: 56px minmax(0, 1fr);
}

.v-timeline--wide {
  grid-template-columns: 72px minmax(0, 1fr);
}

.v-timeline__range {
  position: absolute;
  top: 8px;
  right: 8px;
  z-index: 2;
  display: flex;
  gap: 6px;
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
}

.v-timeline__axis {
  grid-column: 1 / -1;
  grid-row: 1;
  width: 100%;
  height: 100%;
  overflow: visible;
  pointer-events: none;
}

.v-timeline__hit {
  pointer-events: all;
  cursor: pointer;
}

.v-timeline__index,
.v-timeline__index-bg {
  pointer-events: none;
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
