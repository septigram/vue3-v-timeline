// Copyright 2026 STUDIO Septigram
import { nextTick } from 'vue'
import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { yToTime } from '../../src/layout/axis'
import VTimeline from '../../src/VTimeline.vue'
import { TimelineError, type TimelineEvent, type VTimelineExposed } from '../../src/types'

let rootWidth = 800
let plotHeight = 480
let slotWidth = 700
const observers: ResizeObserver[] = []

function installLayout(): void {
  vi.stubGlobal('ResizeObserver', class {
    constructor(callback: ResizeObserverCallback) {
      observers.push({ callback } as unknown as ResizeObserver)
      void callback
    }

    observe(): void {}

    unobserve(): void {}

    disconnect(): void {}
  })
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (this: HTMLElement) {
    if (this.classList.contains('v-timeline__slots')) return slotWidth
    if (this.classList.contains('v-timeline')) return rootWidth
    return 0
  })
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function (this: HTMLElement) {
    if (this.classList.contains('v-timeline__axis-host')) return plotHeight
    return 0
  })
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
    if (this.classList.contains('v-timeline__measure-item')) return 36
    return 0
  })
}

async function settle(): Promise<void> {
  for (let count = 0; count < 12; count += 1) await nextTick()
}

function api(wrapper: VueWrapper): VTimelineExposed {
  return wrapper.vm as unknown as VTimelineExposed
}

function point(id: string, at: number, type = 'note'): TimelineEvent {
  return { id, start: at, end: at, granularity: 'second', type }
}

describe('VTimeline DOM', () => {
  beforeEach(() => {
    rootWidth = 800
    plotHeight = 480
    slotWidth = 700
    observers.length = 0
    installLayout()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('UT-DOM-01 同一時刻 10000 件は開始マーカー 1 とスロット 1 になる', async () => {
    const at = Date.parse('2026-06-15T00:00:00.000Z')
    const events = Array.from({ length: 10_000 }, (_, index) => point(String(index), at))
    const wrapper = mount(VTimeline, { props: { events }, slots: { default: '<span class="body" />' } })
    await settle()
    api(wrapper).showRange(at - 86_400_000, at + 86_400_000)
    await settle()
    expect(wrapper.findAll('.v-timeline__marker')).toHaveLength(6)
    expect(wrapper.findAll('.v-timeline__slot')).toHaveLength(1)
    expect(wrapper.find('.v-timeline__marker').attributes('data-role')).toBe('start')
  })

  it('UT-DOM-02 100 年に均一な 10000 件を 14 日表示するとマーカーは 500 未満', async () => {
    const start = Date.parse('1926-01-01T00:00:00.000Z')
    const end = Date.parse('2026-01-01T00:00:00.000Z')
    const step = (end - start) / 9999
    const events = Array.from({ length: 10_000 }, (_, index) => point(String(index), Math.round(start + index * step)))
    const wrapper = mount(VTimeline, { props: { events } })
    await settle()
    const viewStart = Date.parse('1976-06-01T00:00:00.000Z')
    api(wrapper).showRange(viewStart, viewStart + 14 * 86_400_000)
    await settle()
    const count = wrapper.findAll('.v-timeline__marker').length
    expect(count).toBeGreaterThan(0)
    expect(count).toBeLessThan(500)
  })

  it('UT-DOM-03 点と期間と折りたたみのマーカー、スロット、終了クリックを分ける', async () => {
    const start = Date.parse('2026-06-15T00:00:00.000Z')
    const events = [
      point('point', start),
      { id: 'span', start: start + 12 * 3_600_000, end: start + 13 * 3_600_000, granularity: 'minute' as const, type: 'span' },
      point('overlap', start + 24 * 3_600_000),
      point('overlap-b', start + 24 * 3_600_000 + 60_000),
    ]
    const wrapper = mount(VTimeline, {
      props: { events },
      slots: {
        default: `
          <span class="slot-body">{{ displayIndex }}/{{ total }} {{ formattedStart }}</span>
        `,
      },
    })
    await settle()
    api(wrapper).showRange(start - 86_400_000, start + 2 * 86_400_000)
    await settle()
    const pointMarker = wrapper.find('[data-event-id="point"][data-role="start"].v-timeline__marker')
    expect(pointMarker.exists()).toBe(true)
    expect(wrapper.find('[data-event-id="point"][data-role="end"]').exists()).toBe(false)
    const span = wrapper.get('[data-event-id="span"].v-timeline__marker')
    expect(span.attributes('d')).toContain('A')
    expect(span.attributes('d')).toContain('L')
    expect(wrapper.find('[data-event-id="span"][data-role="end"]').exists()).toBe(false)
    const indexed = wrapper.findAll('.v-timeline__index')
    expect(indexed.length).toBeGreaterThan(0)
    expect(indexed.every((node) => node.attributes('data-role') == null)).toBe(true)
    const index = wrapper.get('.v-timeline__index')
    const background = wrapper.get('.v-timeline__index-bg')
    const markerLeft = Number(wrapper.get('[data-event-id="overlap"].v-timeline__marker').attributes('d')?.split(' ')[1])
    expect(background.attributes('fill')).toBe('#fff')
    expect(Number(index.attributes('x'))).toBeLessThan(markerLeft)
    expect(Number(background.attributes('x')) + Number(background.attributes('width'))).toBeLessThanOrEqual(markerLeft)
    expect(wrapper.text()).toContain('1/')
    const before = wrapper.find('.v-timeline__index').text()
    await wrapper.get('[data-event-id="span"].v-timeline__hit').trigger('click')
    await settle()
    expect(wrapper.find('.v-timeline__index').text()).toBe(before)
    expect(wrapper.get('[data-event-id="overlap"].v-timeline__marker').attributes('data-rank')).toBe('1')
    expect(wrapper.get('[data-event-id="overlap-b"].v-timeline__marker').attributes('data-rank')).toBe('2')
    await wrapper.get('[data-event-id="overlap"].v-timeline__hit').trigger('click')
    await settle()
    expect(wrapper.find('.v-timeline__index').text()).not.toBe(before)
  })

  it('両端が表示範囲の外にある期間イベントを描き、離れた点のマーカーは残す', async () => {
    const start = Date.parse('2026-06-15T00:00:00.000Z')
    const end = start + 86_400_000
    const events = [
      { id: 'long', start: start - 10 * 86_400_000, end: end + 10 * 86_400_000, granularity: 'day' as const, type: 'span' },
      point('a', start + 3_600_000),
      point('b', start + 12 * 3_600_000),
      point('c', start + 20 * 3_600_000),
    ]
    const wrapper = mount(VTimeline, { props: { events }, slots: { default: '<span class="body" />' } })
    await settle()
    api(wrapper).showRange(start, end)
    await settle()
    for (const id of ['long', 'a', 'b', 'c']) {
      expect(wrapper.find(`[data-event-id="${id}"].v-timeline__marker`).exists()).toBe(true)
    }
    expect(wrapper.get('[data-event-id="long"].v-timeline__marker').attributes('data-rank')).toBe('1')
    expect(wrapper.get('[data-event-id="b"].v-timeline__marker').attributes('data-rank')).toBe('2')
  })

  it('UT-DOM-04 不正なイベントは invalid を 1 回出し、有効なイベントは描く', async () => {
    const at = Date.parse('2026-06-15T00:00:00.000Z')
    const onInvalid = vi.fn()
    const wrapper = mount(VTimeline, {
      props: {
        events: [
          { id: '', start: at, end: at, granularity: 'day', type: 'x' },
          point('ok', at),
        ],
        onInvalid,
      },
    })
    await settle()
    api(wrapper).showRange(at - 1000, at + 86_400_000)
    await settle()
    expect(onInvalid).toHaveBeenCalledTimes(1)
    expect(onInvalid.mock.calls[0][0].reason).toBe('id')
    expect(wrapper.findAll('.v-timeline__marker')).toHaveLength(1)
    expect(wrapper.find('.v-timeline__marker').attributes('data-event-id')).toBe('ok')
  })

  it('UT-DOM-05 初期タイムゾーンと showRange、setTimezone の成功と失敗', async () => {
    const wrapper = mount(VTimeline, { props: { events: [] } })
    await settle()
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
    expect(wrapper.get('.v-timeline').attributes('data-timezone')).toBe(zone)
    const start = Date.parse('2026-06-01T00:00:00.000Z')
    const end = Date.parse('2026-06-15T00:00:00.000Z')
    const before = wrapper.get('.v-timeline').attributes('data-start')
    expect(() => api(wrapper).showRange('not-a-date', end)).toThrow(TimelineError)
    expect(wrapper.get('.v-timeline').attributes('data-start')).toBe(before)
    api(wrapper).showRange(start, end)
    await settle()
    const root = wrapper.get('.v-timeline')
    expect(Number(root.attributes('data-start'))).toBe(start)
    expect(Number(root.attributes('data-end'))).toBe(end)
    const shown = { startMs: start, endMs: end }
    expect(yToTime(0, shown, plotHeight, 'older-top')).toBe(start)
    expect(yToTime(plotHeight, shown, plotHeight, 'older-top')).toBe(end)
    expect(() => api(wrapper).setTimezone('Not/AZone')).toThrow(TimelineError)
    expect(root.attributes('data-timezone')).toBe(zone)
    expect(Number(root.attributes('data-start'))).toBe(start)
    api(wrapper).setTimezone('UTC')
    await settle()
    expect(root.attributes('data-timezone')).toBe('UTC')
    expect(Number(root.attributes('data-start'))).toBe(start)
    expect(Number(root.attributes('data-end'))).toBe(end)
  })

  it('UT-DOM-06 幅 320px と 600px で列幅が変わり、範囲ボタンが右上にある', async () => {
    rootWidth = 320
    const wrapper = mount(VTimeline, { props: { events: [] } })
    await settle()
    const root = wrapper.get('.v-timeline')
    const axis = wrapper.get('.v-timeline__axis-host').element as HTMLElement
    const buttons = wrapper.get('.v-timeline__range').findAll('button')
    expect(root.classes()).toContain('v-timeline--narrow')
    expect(root.element.getAttribute('style')).toContain('overflow-x: hidden')
    expect(wrapper.find('.v-timeline__scale-select').exists()).toBe(false)
    expect(axis.style.width).toBe('56px')
    expect(axis.style.gridColumn).toBe('1')
    expect(axis.style.gridRow).toBe('1')
    expect(buttons.map((button) => button.text())).toEqual(['ー', '▢', '＋'])
    expect(wrapper.get('.v-timeline__range').element.getAttribute('style')).toBeNull()
    rootWidth = 600
    observers.forEach((observer) => {
      const callback = (observer as unknown as { callback: ResizeObserverCallback }).callback
      callback([], observer)
    })
    await settle()
    expect(root.classes()).toContain('v-timeline--wide')
    expect(axis.style.width).toBe('72px')
    expect(axis.style.gridColumn).toBe('1')
    expect(axis.style.gridRow).toBe('1')
  })

  it('UT-DOM-11 範囲ボタンは√2倍、初期範囲、1/√2倍にする', async () => {
    const wrapper = mount(VTimeline, { props: { events: [] } })
    await settle()
    const start = Date.parse('2026-06-01T00:00:00.000Z')
    const end = Date.parse('2026-06-15T00:00:00.000Z')
    const span = end - start
    api(wrapper).showRange(start, end)
    await settle()
    const root = wrapper.get('.v-timeline')
    const buttons = wrapper.get('.v-timeline__range').findAll('button')
    expect(buttons.map((button) => button.text())).toEqual(['ー', '▢', '＋'])
    expect(buttons[0].attributes('aria-label')).toBe('表示範囲を拡大')
    expect(buttons[2].attributes('aria-label')).toBe('表示範囲を縮小')
    const read = () => ({
      startMs: Number(root.attributes('data-start')),
      endMs: Number(root.attributes('data-end')),
    })
    await wrapper.get('[aria-label="表示範囲を拡大"]').trigger('click')
    await settle()
    const expanded = read()
    expect((expanded.endMs - expanded.startMs) / span).toBeCloseTo(Math.sqrt(2), 10)
    expect((expanded.startMs + expanded.endMs) / 2).toBeCloseTo((start + end) / 2, 4)
    await wrapper.get('[aria-label="表示範囲を縮小"]').trigger('click')
    await settle()
    const restored = read()
    expect(restored.startMs).toBeCloseTo(start, 4)
    expect(restored.endMs).toBeCloseTo(end, 4)
    const wheel = new WheelEvent('wheel', { deltaY: 80, cancelable: true, bubbles: true })
    Object.defineProperty(wheel, 'clientY', { value: 120 })
    root.element.dispatchEvent(wheel)
    await settle()
    expect(read().startMs).not.toBe(start)
    await wrapper.get('[aria-label="初期表示範囲"]').trigger('click')
    await settle()
    expect(read()).toEqual({ startMs: start, endMs: end })
  })

  it('UT-DOM-07 ホイール、ピンチ、スワイプ、マウスドラッグを割り当てる', async () => {
    const at = Date.parse('2026-06-15T00:00:00.000Z')
    const wrapper = mount(VTimeline, { props: { events: [point('a', at)] } })
    await settle()
    const start = at - 5 * 86_400_000
    const end = at + 5 * 86_400_000
    api(wrapper).showRange(start, end)
    await settle()
    const root = wrapper.get('.v-timeline')
    const read = () => ({
      startMs: Number(root.attributes('data-start')),
      endMs: Number(root.attributes('data-end')),
    })
    const beforePan = read()
    const wheel = new WheelEvent('wheel', { deltaY: 80, cancelable: true, bubbles: true })
    Object.defineProperty(wheel, 'clientY', { value: 120 })
    root.element.dispatchEvent(wheel)
    await settle()
    expect(wheel.defaultPrevented).toBe(true)
    const afterPan = read()
    expect(afterPan.startMs).toBeGreaterThan(beforePan.startMs)
    const anchorBefore = yToTime(120, afterPan, plotHeight, 'older-top')
    const zoom = new WheelEvent('wheel', { deltaY: 80, cancelable: true, bubbles: true })
    Object.defineProperty(zoom, 'clientY', { value: 120 })
    Object.defineProperty(zoom, 'ctrlKey', { value: true })
    root.element.dispatchEvent(zoom)
    await settle()
    expect(zoom.defaultPrevented).toBe(true)
    const afterZoom = read()
    expect(afterZoom.endMs - afterZoom.startMs).not.toBe(afterPan.endMs - afterPan.startMs)
    expect(yToTime(120, afterZoom, plotHeight, 'older-top')).toBeCloseTo(anchorBefore)
    const swipeBefore = read()
    root.element.dispatchEvent(new PointerEvent('pointerdown', {
      pointerId: 1, pointerType: 'touch', clientY: 40, bubbles: true, cancelable: true,
    }))
    const swipe = new PointerEvent('pointermove', {
      pointerId: 1, pointerType: 'touch', clientY: 90, bubbles: true, cancelable: true,
    })
    root.element.dispatchEvent(swipe)
    await settle()
    expect(swipe.defaultPrevented).toBe(true)
    expect(read().startMs).not.toBe(swipeBefore.startMs)
    root.element.dispatchEvent(new PointerEvent('pointerup', { pointerId: 1, pointerType: 'touch', bubbles: true }))
    const still = read()
    root.element.dispatchEvent(new PointerEvent('pointerdown', {
      pointerId: 7, pointerType: 'touch', clientX: 10, clientY: 10, bubbles: true,
    }))
    root.element.dispatchEvent(new PointerEvent('pointerdown', {
      pointerId: 8, pointerType: 'touch', clientX: 10, clientY: 110, bubbles: true,
    }))
    const pinch = new PointerEvent('pointermove', {
      pointerId: 7, pointerType: 'touch', clientX: 10, clientY: 50, bubbles: true, cancelable: true,
    })
    root.element.dispatchEvent(pinch)
    root.element.dispatchEvent(new PointerEvent('pointermove', {
      pointerId: 8, pointerType: 'touch', clientX: 10, clientY: 150, bubbles: true, cancelable: true,
    }))
    await settle()
    expect(pinch.defaultPrevented).toBe(true)
    expect(read()).toEqual(still)
    root.element.dispatchEvent(new PointerEvent('pointerup', { pointerId: 7, pointerType: 'touch', bubbles: true }))
    root.element.dispatchEvent(new PointerEvent('pointerup', { pointerId: 8, pointerType: 'touch', bubbles: true }))
    const parked = read()
    root.element.dispatchEvent(new PointerEvent('pointerdown', {
      pointerId: 3, pointerType: 'mouse', clientY: 20, bubbles: true,
    }))
    root.element.dispatchEvent(new PointerEvent('pointermove', {
      pointerId: 3, pointerType: 'mouse', clientY: 160, bubbles: true, cancelable: true,
    }))
    await settle()
    expect(read()).toEqual(parked)
  })

  it('UT-DOM-08 キーボードでは表示インデックスが変わらない', async () => {
    const at = Date.parse('2026-06-15T00:00:00.000Z')
    const wrapper = mount(VTimeline, {
      props: { events: [point('a', at), point('b', at + 1000)] },
      slots: { default: '<span>{{ displayIndex }}/{{ total }}</span>' },
    })
    await settle()
    api(wrapper).showRange(at - 86_400_000, at + 86_400_000)
    await settle()
    const before = wrapper.find('.v-timeline__index').text()
    const hit = wrapper.get('[data-role="start"].v-timeline__hit')
    await hit.trigger('keydown', { key: 'Enter' })
    await hit.trigger('keydown', { key: ' ' })
    await settle()
    expect(wrapper.find('.v-timeline__index').text()).toBe(before)
  })

  it('UT-DOM-09 接続線はマーカーとスロットを結び、両端同士は結ばない', async () => {
    const at = Date.parse('2026-06-15T00:00:00.000Z')
    const wrapper = mount(VTimeline, {
      props: { events: [{ id: 'span', start: at, end: at + 3_600_000, granularity: 'minute', type: 'span' }] },
    })
    await settle()
    api(wrapper).showRange(at - 86_400_000, at + 86_400_000)
    await settle()
    const links = wrapper.findAll('.v-timeline__link')
    expect(links).toHaveLength(1)
    const slot = wrapper.get<HTMLDivElement>('.v-timeline__slot').element
    const slotTop = String(Number.parseFloat(slot.style.top))
    const markerTop = Number(wrapper.get('.v-timeline__marker').attributes('d')?.split(' ')[2])
    expect(links[0].attributes('x1')).not.toBe(links[0].attributes('x2'))
    expect(Number(links[0].attributes('y2'))).toBe(Number.parseFloat(slotTop) + 21)
    expect(slot.classList.contains('v-timeline__event')).toBe(true)
    expect(links[0].attributes('x2')).toBe('102')
    expect(slot.style.left).toBe('30px')
    expect(Number(links[0].attributes('y1'))).toBeCloseTo(markerTop, 2)
    expect(wrapper.get('.v-timeline__axis > line').attributes('stroke-width')).toBe('4')
    const roles = wrapper.findAll('.v-timeline__marker').map((node) => node.attributes('data-role'))
    expect(roles).toEqual(['start'])
    expect(wrapper.get('.v-timeline__marker').attributes('d')).toContain('L')
  })

  it('UT-DOM-10 入力配列を並べ替えず、インプレースの時刻変更を反映する', async () => {
    const { reactive, toRaw } = await import('vue')
    const later = point('later', 2_000)
    const earlier = point('earlier', 1_000)
    const events = reactive([later, earlier])
    let seen = ''
    const wrapper = mount(VTimeline, {
      props: { events },
      slots: {
        default: (props: { formattedStart: string; event: TimelineEvent }) => {
          if (props.event.id === 'later') seen = props.formattedStart
          return props.formattedStart
        },
      },
    })
    await settle()
    api(wrapper).showRange(0, 20_000)
    await settle()
    expect(events.map((event) => event.id)).toEqual(['later', 'earlier'])
    expect(toRaw(events[0])).toBe(later)
    expect(toRaw(events[1])).toBe(earlier)
    const before = seen
    events[0].start = 8_000
    events[0].end = 8_000
    await settle()
    expect(events.map((event) => event.id)).toEqual(['later', 'earlier'])
    expect(seen).not.toBe(before)
  })

  it('UT-DOM-12 マーカーとスロットのクリックは入力されたイベントを渡す', async () => {
    const at = Date.parse('2026-06-15T00:00:00.000Z')
    const single = point('point', at)
    const first = point('overlap', at + 86_400_000)
    const second = point('overlap-b', at + 86_400_000 + 60_000)
    const wrapper = mount(VTimeline, {
      props: { events: [single, first, second] },
      slots: { default: '<span>{{ event.id }}</span>' },
    })
    await settle()
    api(wrapper).showRange(at - 86_400_000, at + 2 * 86_400_000)
    await settle()
    await wrapper.get('.v-timeline').trigger('click')
    expect(wrapper.emitted('click')).toBeUndefined()
    await wrapper.get('[data-event-id="point"].v-timeline__hit').trigger('click')
    await settle()
    await wrapper.get('[data-event-id="point"].v-timeline__slot').trigger('click')
    await settle()
    const before = wrapper.find('.v-timeline__index').text()
    await wrapper.get('[data-event-id="overlap"].v-timeline__hit').trigger('click')
    await settle()
    expect(wrapper.find('.v-timeline__index').text()).not.toBe(before)
    const clicks = wrapper.emitted('click')
    expect(clicks?.[0]?.[0]).toBe(single)
    expect(clicks?.[1]?.[0]).toBe(single)
    expect(clicks?.[2]?.[0]).toBe(first)
  })
})
