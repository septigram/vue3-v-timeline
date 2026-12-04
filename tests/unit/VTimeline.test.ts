// Copyright 2026 STUDIO Septigram
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { h, nextTick } from 'vue'
import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { yToTime } from '../../src/layout/axis'
import { panRange, zoomRange } from '../../src/interaction/panZoom'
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

function replaceProps(wrapper: VueWrapper, props: Record<string, unknown>): Promise<void> {
  return wrapper.setProps(props as never)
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

  it('UT-DOM-01 同一時刻 10000 件はマーカー全件を描き、下の空きに収まる枠だけ足す', async () => {
    const at = Date.parse('2026-06-15T00:00:00.000Z')
    const events = Array.from({ length: 10_000 }, (_, index) => point(String(index), at))
    const wrapper = mount(VTimeline, { props: { events }, slots: { default: '<span class="body" />' } })
    await settle()
    api(wrapper).showRange(at - 86_400_000, at + 86_400_000)
    await settle()
    expect(wrapper.findAll('.v-timeline__marker')).toHaveLength(10_000)
    expect(wrapper.findAll('.v-timeline__slot').length).toBeGreaterThan(1)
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
      point('overlap', start + 2 * 86_400_000 - 2_000),
      point('overlap-b', start + 2 * 86_400_000 - 1_000),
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
    const peekMs = 6 * (end - start) / plotHeight
    const edge = mount(VTimeline, {
      props: {
        events: [
          point('cap', start - peekMs / 2),
          point('clear', start - peekMs * 3),
        ],
      },
    })
    await settle()
    api(edge).showRange(start, end)
    await settle()
    expect(edge.find('[data-event-id="cap"].v-timeline__marker').exists()).toBe(true)
    expect(edge.find('[data-event-id="clear"].v-timeline__marker').exists()).toBe(false)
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
    const bar = wrapper.get('.v-timeline__scrollbar')
    const thumb = wrapper.get('.v-timeline__scrollbar-thumb')
    expect(bar.attributes('role')).toBe('scrollbar')
    expect(Number.parseFloat((thumb.element as HTMLElement).style.height)).toBe(plotHeight)
    const day = 86_400_000
    const origin = Date.parse('2020-01-01T00:00:00.000Z')
    const ranged = mount(VTimeline, {
      props: { events: [point('a', origin), point('b', origin + 10 * day)] },
    })
    await settle()
    api(ranged).showRange(origin, origin + 2 * day)
    await settle()
    const rangedThumb = ranged.get('.v-timeline__scrollbar-thumb').element as HTMLElement
    expect(Number.parseFloat(rangedThumb.style.height)).toBeGreaterThanOrEqual(24)
    expect(Number.parseFloat(rangedThumb.style.height)).toBeLessThan(plotHeight)
    const earlyTop = Number.parseFloat(rangedThumb.style.top)
    expect(earlyTop).toBeGreaterThan(0)
    api(ranged).showRange(origin + 8 * day, origin + 10 * day)
    await settle()
    expect(Number.parseFloat(rangedThumb.style.top)).toBeGreaterThan(earlyTop)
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
      attachTo: document.body,
      props: {
        selectable: true,
        events: [point('a', at + 86_400_000 - 2_000), point('b', at + 86_400_000 - 1_000)],
      },
      slots: { default: '<span>{{ displayIndex }}/{{ total }}</span>' },
    })
    await settle()
    api(wrapper).showRange(at - 86_400_000, at + 86_400_000)
    await settle()
    const before = wrapper.find('.v-timeline__index').text()
    const hit = wrapper.get('[data-role="start"].v-timeline__hit')
    await hit.trigger('keydown', { key: 'Enter' })
    await hit.trigger('keydown', { key: ' ' })
    const root = wrapper.get('.v-timeline')
    ;(root.element as HTMLElement).focus()
    await root.trigger('keydown', { key: 'Tab' })
    await root.trigger('keydown', { key: 'Enter' })
    await root.trigger('keydown', { key: ' ' })
    await settle()
    expect(wrapper.find('.v-timeline__index').text()).toBe(before)
    expect(api(wrapper).getSelection()).toHaveLength(1)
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
    const first = point('overlap', at + 2 * 86_400_000 - 2_000)
    const second = point('overlap-b', at + 2 * 86_400_000 - 1_000)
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

  it('UT-DOM-13 ホバーはクラスで薄い水色へ 180ms で変わる', () => {
    const source = readFileSync(resolve(process.cwd(), 'src/VTimeline.vue'), 'utf8')
    const css = source.slice(source.indexOf('<style scoped>'))
    const button = css.match(/\.v-timeline__range button:hover[^{]*\{[^}]*\}/)?.[0] ?? ''
    const slot = css.match(/\.v-timeline__event\.v-timeline__hovered[^{]*\{[^}]*\}/)?.[0] ?? ''
    const marker = css.match(/\.v-timeline__marker\.v-timeline__hovered[^{]*\{[^}]*\}/)?.[0] ?? ''
    const focused = css.match(/\.v-timeline__marker\.v-timeline__focused[\s\S]*?\}/)?.[0] ?? ''
    expect(button).toContain('#e0f2fe')
    expect(button).toContain('#7dd3fc')
    expect(css).not.toContain('.v-timeline__range.v-timeline__hovered')
    expect(slot).toContain('#e0f2fe')
    expect(slot).toContain('#7dd3fc')
    expect(marker).toContain('fill: #e0f2fe')
    expect(marker).not.toContain('stroke')
    expect(focused).toContain('stroke: blue')
    expect(css).toContain('border-color: blue')
    expect(css).toContain('180ms ease')
    expect(css).not.toContain('.v-timeline__slot:hover')
    expect(css).not.toContain('.v-timeline__pin:hover')
  })

  it('UT-TIME-07 単位が変わっても表示範囲は動かず、解決後の時刻をスロットへ渡す', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(Date.parse('2026-12-03T12:00:00.000Z'))
    const open: TimelineEvent = { id: 'open', start: null, end: null, granularity: 'day', type: 'note' }
    const wrapper = mount(VTimeline, {
      props: { events: [open] },
      slots: {
        default: (props: { formattedStart: string; formattedEnd: string }) =>
          h('span', { class: 'open' }, `${props.formattedStart}|${props.formattedEnd}`),
      },
    })
    try {
      await settle()
      api(wrapper).setTimezone('Asia/Tokyo')
      const start = Date.parse('2026-12-02T15:00:00.000Z')
      const end = Date.parse('2026-12-05T15:00:00.000Z')
      api(wrapper).showRange(start, end)
      await settle()
      expect(wrapper.attributes('data-start')).toBe(String(start))
      expect(wrapper.attributes('data-end')).toBe(String(end))
      expect(wrapper.get('.open').text()).toBe('2026-12-03|2026-12-04')
      await vi.advanceTimersByTimeAsync(3 * 60 * 60 * 1000)
      await settle()
      expect(wrapper.attributes('data-start')).toBe(String(start))
      expect(wrapper.attributes('data-end')).toBe(String(end))
      expect(wrapper.get('.open').text()).toBe('2026-12-04|2026-12-05')
      expect(open.start).toBeNull()
      expect(open.end).toBeNull()
      expect(() => api(wrapper).showRange(null as unknown as number, end)).toThrow(TimelineError)
      expect(wrapper.attributes('data-start')).toBe(String(start))
      expect(wrapper.attributes('data-end')).toBe(String(end))
    } finally {
      wrapper.unmount()
      vi.useRealTimers()
    }
  })

  it('UT-DOM-14 選択は selectable のときだけ変わり、画面内の非表示を表示中にする', async () => {
    const at = Date.parse('2026-06-15T12:00:00.000Z')
    const first = point('first', at)
    const second = point('second', at + 1)
    const later = point('later', at - 10 * 86_400_000)
    const outside = point('outside', at - 100 * 86_400_000)
    const events = [first, second, later, outside]
    const wrapper = mount(VTimeline, {
      props: { events, selectable: false },
      slots: { default: '<span>{{ event.id }}</span>' },
    })
    await settle()
    api(wrapper).showRange(at - 30 * 86_400_000, at + 60_000)
    await settle()
    expect(wrapper.find('[data-event-id="outside"].v-timeline__slot').exists()).toBe(false)
    expect(wrapper.find('[data-event-id="second"].v-timeline__slot').exists()).toBe(false)
    expect(wrapper.find('[data-event-id="first"].v-timeline__slot').exists()).toBe(true)
    const keptStart = wrapper.attributes('data-start')
    await wrapper.get('.v-timeline__slot').trigger('click')
    expect(() => api(wrapper).setSelection([])).not.toThrow()
    expect(api(wrapper).getSelection()).toEqual([])
    expect(wrapper.emitted('select')).toBeUndefined()
    expect(api(wrapper).getTimelineEvents()).toBe(events)
    await replaceProps(wrapper, { selectable: true })
    api(wrapper).setSelection([second, first])
    await settle()
    expect(wrapper.find('[data-event-id="first"].v-timeline__slot').exists()).toBe(true)
    expect(wrapper.find('[data-event-id="second"].v-timeline__slot').exists()).toBe(false)
    api(wrapper).setSelection([])
    api(wrapper).setSelection([first, second])
    await settle()
    expect(wrapper.find('[data-event-id="second"].v-timeline__slot').exists()).toBe(true)
    expect(wrapper.find('[data-event-id="first"].v-timeline__slot').exists()).toBe(false)
    const selected = wrapper.emitted('select')?.length ?? 0
    api(wrapper).setSelection([second, first])
    expect(wrapper.emitted('select')).toHaveLength(selected)
    api(wrapper).setSelection([])
    await settle()
    expect(api(wrapper).getSelection()).toEqual([])
    expect(wrapper.find('[data-event-id="second"].v-timeline__slot').exists()).toBe(true)
    api(wrapper).setSelection([later, { id: 'missing', start: at, end: at, granularity: 'second', type: 'note' }])
    expect(api(wrapper).getSelection()).toEqual([later])
    api(wrapper).setSelection([outside])
    await settle()
    expect(wrapper.attributes('data-start')).toBe(keptStart)
    expect(wrapper.find('[data-event-id="outside"].v-timeline__slot').exists()).toBe(false)
    await replaceProps(wrapper, { events: [first, second, later] })
    await settle()
    expect(api(wrapper).getSelection()).toEqual([])
    api(wrapper).setSelection([first])
    await settle()
    expect(wrapper.find('[data-event-id="first"].v-timeline__slot').exists()).toBe(true)
    await wrapper.get('[data-event-id="later"].v-timeline__slot').trigger('click', { ctrlKey: true })
    expect(api(wrapper).getSelection()).toEqual([first, later])
    await wrapper.get('[data-event-id="later"].v-timeline__slot').trigger('click', { shiftKey: true })
    expect(api(wrapper).getSelection().map((event) => event.id)).toEqual(['later'])
    const beforeIndex = wrapper.find('.v-timeline__index').text()
    await wrapper.get('[data-event-id="first"].v-timeline__hit').trigger('click')
    await settle()
    expect(wrapper.find('.v-timeline__index').text()).not.toBe(beforeIndex)
    expect(wrapper.find('[data-event-id="second"].v-timeline__slot').exists()).toBe(true)
    expect(api(wrapper).getSelection().map((event) => event.id)).toEqual(['second'])
    const marked = wrapper.findAll('.v-timeline__event, .v-timeline__marker, .v-timeline__link')
    for (const node of marked) {
      expect(node.attributes('role')).toBeUndefined()
      expect(Object.keys(node.attributes()).some((name) => name.startsWith('aria-'))).toBe(false)
    }
    await replaceProps(wrapper, { selectable: false })
    api(wrapper).setSelection([])
    expect(api(wrapper).getSelection().map((event) => event.id)).toEqual(['second'])
  })

  it('UT-DOM-19 マーカーのクリックは重なりと selectable で選択と表示を分ける', async () => {
    const at = Date.parse('2026-06-15T12:00:00.000Z')
    const alone = point('alone', at - 20 * 86_400_000)
    const first = point('first', at)
    const second = point('second', at + 1)
    const wrapper = mount(VTimeline, {
      props: { events: [alone, first, second], selectable: false },
      slots: { default: '<span>{{ event.id }}</span>' },
    })
    await settle()
    api(wrapper).showRange(at - 30 * 86_400_000, at + 60_000)
    await settle()
    expect(wrapper.find('[data-event-id="first"].v-timeline__slot').exists()).toBe(true)
    expect(wrapper.find('[data-event-id="second"].v-timeline__slot').exists()).toBe(false)
    await wrapper.get('[data-event-id="alone"].v-timeline__hit').trigger('click')
    await settle()
    expect(api(wrapper).getSelection()).toEqual([])
    expect(wrapper.emitted('click')?.at(-1)?.[0]).toBe(alone)
    expect(wrapper.find('[data-event-id="alone"].v-timeline__slot').exists()).toBe(true)
    await wrapper.get('[data-event-id="second"].v-timeline__hit').trigger('click')
    await settle()
    expect(wrapper.find('[data-event-id="second"].v-timeline__slot').exists()).toBe(true)
    expect(api(wrapper).getSelection()).toEqual([])
    const shownSecond = wrapper.find('.v-timeline__index').text()
    await wrapper.get('[data-event-id="second"].v-timeline__hit').trigger('click')
    await settle()
    expect(wrapper.find('.v-timeline__index').text()).not.toBe(shownSecond)
    expect(wrapper.find('[data-event-id="first"].v-timeline__slot').exists()).toBe(true)
    expect(api(wrapper).getSelection()).toEqual([])
    await replaceProps(wrapper, { selectable: true })
    await wrapper.get('[data-event-id="alone"].v-timeline__hit').trigger('click')
    expect(api(wrapper).getSelection().map((event) => event.id)).toEqual(['alone'])
    api(wrapper).setSelection([second])
    await settle()
    expect(wrapper.find('[data-event-id="second"].v-timeline__slot').exists()).toBe(true)
    await wrapper.get('[data-event-id="first"].v-timeline__hit').trigger('click')
    await settle()
    expect(wrapper.find('[data-event-id="first"].v-timeline__slot').exists()).toBe(true)
    expect(api(wrapper).getSelection().map((event) => event.id)).toEqual(['first'])
    await wrapper.get('[data-event-id="first"].v-timeline__hit').trigger('click')
    await settle()
    expect(wrapper.find('[data-event-id="second"].v-timeline__slot').exists()).toBe(true)
    expect(api(wrapper).getSelection().map((event) => event.id)).toEqual(['second'])
    await replaceProps(wrapper, { selectable: false })
    await wrapper.get('[data-event-id="second"].v-timeline__hit').trigger('click')
    await settle()
    expect(wrapper.find('[data-event-id="first"].v-timeline__slot').exists()).toBe(true)
    expect(api(wrapper).getSelection().map((event) => event.id)).toEqual(['second'])
    await replaceProps(wrapper, { selectable: true })
    const selects = wrapper.emitted('select')?.length ?? 0
    await wrapper.get('[data-event-id="second"].v-timeline__hit').trigger('click')
    await settle()
    expect(wrapper.find('[data-event-id="second"].v-timeline__slot').exists()).toBe(true)
    expect(api(wrapper).getSelection().map((event) => event.id)).toEqual(['second'])
    expect(wrapper.emitted('select')?.length ?? 0).toBe(selects)
  })

  it('UT-DOM-15 状態クラスは枠とマーカーと接続線へ同時に付く', async () => {
    const at = Date.parse('2026-06-15T12:00:00.000Z')
    const named = point('named', at, 'a.b')
    const hidden = point('hidden', at + 1, 'a.b')
    const wrapper = mount(VTimeline, {
      attachTo: document.body,
      props: { events: [named, hidden], selectable: true },
      slots: { default: '<span>{{ event.id }}</span>' },
    })
    await settle()
    api(wrapper).showRange(at - 30 * 86_400_000, at + 60_000)
    await settle()
    api(wrapper).setSelection([named])
    const root = wrapper.get('.v-timeline')
    ;(root.element as HTMLElement).focus()
    await root.trigger('keydown', { key: 'Tab' })
    await wrapper.get('[data-event-id="named"].v-timeline__hit').trigger('pointerenter')
    await settle()
    const token = `v-timeline__category-${CSS.escape('a.b')}`
    for (const selector of ['.v-timeline__slot', '.v-timeline__marker', '.v-timeline__link']) {
      const node = wrapper.get(`[data-event-id="named"]${selector}`)
      expect(node.classes()).toEqual(expect.arrayContaining([
        token,
        'v-timeline__selected',
        'v-timeline__focused',
        'v-timeline__hovered',
      ]))
    }
    await wrapper.get('[data-event-id="hidden"].v-timeline__hit').trigger('pointerenter')
    expect(wrapper.get('.v-timeline__slot').classes()).not.toContain('v-timeline__hovered')
    expect(wrapper.get('[data-event-id="hidden"].v-timeline__marker').classes()).toContain('v-timeline__hovered')
    expect(root.classes()).not.toContain('v-timeline__focused')
  })

  it('UT-DOM-16 multiline は type 列を置き、false では軸を 1 本のままにする', async () => {
    const at = Date.parse('2026-06-15T00:00:00.000Z')
    const single = mount(VTimeline, { props: { events: [point('one', at)], multiline: false } })
    await settle()
    api(single).showRange(at - 86_400_000, at + 86_400_000)
    await settle()
    const axisLines = single.findAll('.v-timeline__axis > line').filter((line) => !line.classes().includes('v-timeline__link'))
    expect(axisLines).toHaveLength(1)
    expect(axisLines[0].attributes('x1')).toBe('64')
    const far = point('far', at + 400 * 86_400_000, 'away')
    const folded = point('folded', at + 1, 'near')
    const multi = mount(VTimeline, {
      props: {
        multiline: true,
        events: [point('near', at, 'near'), folded, far],
        markerStyles: { near: { size: 48 } },
      },
      slots: { default: '<span>{{ event.id }}</span>' },
    })
    await settle()
    api(multi).showRange(at - 30 * 86_400_000, at + 60_000)
    await settle()
    const lines = multi.findAll('.v-timeline__axis > line').filter((line) => !line.classes().includes('v-timeline__link'))
    expect(lines.map((line) => line.attributes('x1'))).toEqual(['64', '76'])
    expect(multi.findAll('.v-timeline__marker').length).toBeGreaterThanOrEqual(2)
    const titles = multi.findAll('.v-timeline__title')
    expect(titles.map((title) => title.text())).toEqual(['near', 'away'])
    expect(titles[0].classes().some((name) => name.endsWith('-title'))).toBe(true)
    expect(titles[0].attributes('style')).toContain('color: #334155')
    expect(titles[0].attributes('style')).toContain('left: 64px')
    expect(titles[1].attributes('style')).toContain('left: 76px')
    const rect = multi.get('.v-timeline__index-bg')
    expect(Number(rect.attributes('x')) + Number(rect.attributes('width'))).toBeCloseTo(56)
    expect(multi.get('.v-timeline').attributes('style')).toContain('overflow-x: hidden')
    const css = readFileSync(resolve(process.cwd(), 'src/VTimeline.vue'), 'utf8')
    expect(css).toContain('transform: translateY(-50%) rotate(90deg)')
    expect(css).toContain('transform-origin: left center')
    expect(css).toContain('font-size: 10px')
    expect(css).toContain('line-height: 12px')
    expect(css).toContain('background: #fff')
    expect(css).toContain('pointer-events: none')
    rootWidth = 800
    const many = Array.from({ length: 7 }, (_, index) => point(`t${index}`, at + index * 86_400_000, `type-${index}`))
    const wide = mount(VTimeline, { props: { events: many, multiline: true } })
    await settle()
    api(wide).showRange(at - 86_400_000, at + 8 * 86_400_000)
    await settle()
    expect(wide.get('.v-timeline').attributes('style')).toContain('142px 646px 12px')
    expect(wide.get('.v-timeline__axis-host').attributes('style')).toContain('width: 142px')
  })

  it('UT-DOM-17 キーは根がフォーカスを持つときだけ範囲と内部フォーカスを動かす', async () => {
    const at = Date.parse('2026-06-15T12:00:00.000Z')
    const early = point('early', at - 40 * 86_400_000)
    const shown = point('shown', at)
    const folded = point('folded', at + 1)
    const wrapper = mount(VTimeline, {
      attachTo: document.body,
      props: { events: [shown, folded, early], selectable: true, direction: 'older-bottom' },
      slots: { default: '<span>{{ event.id }}</span>' },
    })
    await settle()
    const start = at - 30 * 86_400_000
    const end = at + 60_000
    api(wrapper).showRange(start, end)
    await settle()
    const root = wrapper.get('.v-timeline')
    const read = () => ({
      startMs: Number(root.attributes('data-start')),
      endMs: Number(root.attributes('data-end')),
    })
    const button = wrapper.get('button').element as HTMLButtonElement
    button.focus()
    const parked = read()
    await root.trigger('keydown', { key: 'PageDown' })
    expect(read()).toEqual(parked)
    ;(root.element as HTMLElement).focus()
    expect(document.activeElement).toBe(root.element)
    await root.trigger('keydown', { key: 'PageDown' })
    const down = read()
    expect(down).toEqual(panRange({ startMs: start, endMs: end }, plotHeight / 2, plotHeight, 'older-bottom'))
    await root.trigger('keydown', { key: 'PageUp' })
    expect(read()).toEqual({ startMs: start, endMs: end })
    await root.trigger('keydown', { key: 'PageUp', shiftKey: true })
    const zoomed = read()
    expect(zoomed.endMs - zoomed.startMs).toBeCloseTo((end - start) / Math.sqrt(2))
    expect((zoomed.startMs + zoomed.endMs) / 2).toBeCloseTo((start + end) / 2)
    api(wrapper).showRange(start, end)
    await settle()
    ;(root.element as HTMLElement).focus()
    await root.trigger('keydown', { key: 'PageDown', shiftKey: true })
    const widened = read()
    expect(widened.startMs).toBeCloseTo(zoomRange(
      { startMs: start, endMs: end },
      plotHeight / 2,
      plotHeight,
      Math.sqrt(2),
      'older-bottom',
    ).startMs)
    const focus = mount(VTimeline, {
      attachTo: document.body,
      props: { events: [shown, folded, early], selectable: true },
      slots: { default: '<span>{{ event.id }}</span>' },
    })
    await settle()
    api(focus).showRange(start, end)
    await settle()
    expect(focus.find('[data-event-id="folded"].v-timeline__slot').exists()).toBe(false)
    const focusRoot = focus.get('.v-timeline')
    ;(focusRoot.element as HTMLElement).focus()
    await focusRoot.trigger('keydown', { key: 'Tab' })
    await settle()
    expect(focus.get('[data-event-id="early"].v-timeline__marker').classes()).toContain('v-timeline__focused')
    expect((Number(focusRoot.attributes('data-start')) + Number(focusRoot.attributes('data-end'))) / 2).toBeCloseTo(at - 40 * 86_400_000)
    await focusRoot.trigger('keydown', { key: 'Tab', shiftKey: true })
    expect(document.activeElement).not.toBe(focusRoot.element)
    api(focus).showRange(start, end)
    await settle()
    ;(focusRoot.element as HTMLElement).focus()
    await focusRoot.trigger('keydown', { key: 'Tab' })
    await focusRoot.trigger('keydown', { key: 'Tab' })
    await focusRoot.trigger('keydown', { key: 'Tab' })
    await settle()
    expect(focus.find('[data-event-id="folded"].v-timeline__slot').exists()).toBe(true)
    const indexText = () => focus.findAll('.v-timeline__index').map((node) => node.text()).join('|')
    const indexBefore = indexText()
    await focusRoot.trigger('keydown', { key: ' ' })
    await settle()
    expect(api(focus).getSelection().map((event) => event.id)).toEqual(['folded'])
    expect(indexText()).toBe(indexBefore)
    await focusRoot.trigger('keydown', { key: 'Tab' })
    expect(document.activeElement).not.toBe(focusRoot.element)
    const empty = mount(VTimeline, { props: { events: [] }, attachTo: document.body })
    await settle()
    const emptyRoot = empty.get('.v-timeline')
    ;(emptyRoot.element as HTMLElement).focus()
    await emptyRoot.trigger('keydown', { key: 'Tab' })
    expect(document.activeElement).not.toBe(emptyRoot.element)
    ;(focusRoot.element as HTMLElement).focus()
    await focusRoot.trigger('keydown', { key: 'Tab' })
    await replaceProps(focus, { events: [shown, folded] })
    await settle()
    expect(document.activeElement).not.toBe(focusRoot.element)
    expect(focus.props()).not.toHaveProperty('keymap')
  })

  it('UT-DOM-18 scrollTo は開始瞬間を中央へ置き、補間は操作で止まる', async () => {
    const start = Date.parse('2026-06-15T03:04:05.000Z')
    const event = {
      id: 'span',
      start,
      end: start + 10 * 86_400_000,
      granularity: 'second' as const,
      type: 'note',
    }
    const hidden = point('hidden', start + 1)
    const viewStart = start - 2 * 86_400_000
    const viewEnd = start + 2 * 86_400_000
    const wrapper = mount(VTimeline, {
      props: { events: [event, hidden] },
      slots: { default: '<span>{{ event.id }}</span>' },
    })
    await settle()
    api(wrapper).showRange(viewStart, viewEnd)
    await settle()
    const shiftedStart = start - 6 * 86_400_000
    const shiftedEnd = start - 2 * 86_400_000
    const span = shiftedEnd - shiftedStart
    for (const delay of [undefined, 0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
      api(wrapper).showRange(shiftedStart, shiftedEnd)
      api(wrapper).scrollTo(event, delay)
      await nextTick()
      const currentStart = Number(wrapper.attributes('data-start'))
      const currentEnd = Number(wrapper.attributes('data-end'))
      expect(currentEnd - currentStart).toBeCloseTo(span)
      expect((currentStart + currentEnd) / 2).toBeCloseTo(start)
      expect(currentEnd).toBeLessThan(start + 10 * 86_400_000)
    }
    expect(() => api(wrapper).scrollTo(point('missing', start))).not.toThrow()
    expect(Number(wrapper.attributes('data-start'))).toBeCloseTo(start - span / 2)
    api(wrapper).showRange(start - 30 * 86_400_000, start + 60_000)
    await settle()
    expect(wrapper.find('[data-event-id="hidden"].v-timeline__slot').exists()).toBe(false)
    api(wrapper).scrollTo(hidden)
    await settle()
    expect(wrapper.find('[data-event-id="hidden"].v-timeline__slot').exists()).toBe(true)
    api(wrapper).showRange(shiftedStart, shiftedEnd)
    await settle()
    const frames: FrameRequestCallback[] = []
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      frames.push(callback)
      return frames.length
    })
    vi.stubGlobal('cancelAnimationFrame', () => {
      frames.length = 0
    })
    vi.spyOn(performance, 'now').mockReturnValue(0)
    api(wrapper).scrollTo(event, 10)
    expect(frames).toHaveLength(1)
    const step = frames[0]
    step(5_000)
    await nextTick()
    const mid = Number(wrapper.attributes('data-start'))
    const targetStart = start - span / 2
    expect(mid).toBeGreaterThan(shiftedStart)
    expect(mid).toBeLessThan(targetStart)
    const pending = frames[frames.length - 1]
    wrapper.get('.v-timeline').element.dispatchEvent(new WheelEvent('wheel', {
      deltaY: 120,
      bubbles: true,
      cancelable: true,
    }))
    await nextTick()
    const interrupted = Number(wrapper.attributes('data-start'))
    pending(10_000)
    await nextTick()
    expect(Number(wrapper.attributes('data-start'))).toBe(interrupted)
    expect(interrupted).not.toBeCloseTo(targetStart)
  })
})
