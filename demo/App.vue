<!-- Copyright 2026 STUDIO Septigram -->
<script setup lang="ts">
import { onMounted, ref } from 'vue'
import {
  TimelineError,
  VTimeline,
  type Direction,
  type TimelineEvent,
  type TimelineInvalid,
  type VTimelineExposed,
} from 'vue3-v-timeline'
import {
  events,
  fullRange,
  initialRange,
  markerStyles,
  typeLabels,
  type ChronicleEvent,
} from './data/hideyoshi'

const direction = ref<Direction>('older-top')
const multiline = ref(false)
const selectable = ref(false)
const selectedTitles = ref<string[]>([])
const frameWidth = ref(800)
const timezoneInput = ref('Asia/Tokyo')
const rangeStart = ref(initialRange.start)
const rangeEnd = ref(initialRange.end)
const message = ref('')
const timeline = ref<VTimelineExposed | null>(null)

function chronicle(event: TimelineEvent): ChronicleEvent {
  return event as ChronicleEvent
}

function applyRange(): void {
  try {
    timeline.value?.showRange(rangeStart.value, rangeEnd.value)
    message.value = ''
  } catch (error) {
    message.value = error instanceof TimelineError ? error.code : 'error'
  }
}

function applyZone(): void {
  try {
    timeline.value?.setTimezone(timezoneInput.value)
    message.value = ''
  } catch (error) {
    message.value = error instanceof TimelineError ? error.code : 'error'
  }
}

function showInitialRange(): void {
  rangeStart.value = initialRange.start
  rangeEnd.value = initialRange.end
  applyRange()
}

function showFullRange(): void {
  rangeStart.value = fullRange.start
  rangeEnd.value = fullRange.end
  applyRange()
}

function onInvalid(payload: TimelineInvalid): void {
  message.value = `${payload.reason}:${payload.index}`
}

function onClick(event: TimelineEvent): void {
  message.value = chronicle(event).title
}

function onSelect(chosen: TimelineEvent[]): void {
  selectedTitles.value = chosen.map((event) => chronicle(event).title)
}

onMounted(() => {
  applyZone()
  applyRange()
})
</script>

<template>
  <main class="host">
    <h1>豊臣秀吉</h1>
    <p class="note">月日は Wikipedia 年表の旧暦を、同じ西暦年の月日として置いている。</p>
    <section class="controls">
      <div class="row">
        <span>幅</span>
        <button type="button" @click="frameWidth = 320">320px</button>
        <button type="button" @click="frameWidth = 800">800px</button>
      </div>
      <label class="row">
        方向
        <select v-model="direction">
          <option value="older-top">上が古い</option>
          <option value="older-bottom">下が古い</option>
        </select>
      </label>
      <label class="row">
        <input v-model="multiline" type="checkbox" />
        複数軸
      </label>
      <label class="row">
        <input v-model="selectable" type="checkbox" />
        選択
      </label>
      <p class="selection">選択中: {{ selectedTitles.join('、') || 'なし' }}</p>
      <label class="row">
        タイムゾーン
        <input v-model="timezoneInput" type="text" spellcheck="false" />
        <button type="button" @click="applyZone">適用</button>
      </label>
      <label class="row">
        開始
        <input v-model="rangeStart" type="text" spellcheck="false" />
      </label>
      <label class="row">
        終了
        <input v-model="rangeEnd" type="text" spellcheck="false" />
        <button type="button" @click="applyRange">範囲を表示</button>
      </label>
      <div class="row">
        <span>範囲</span>
        <button type="button" @click="showInitialRange">1560–1590年</button>
        <button type="button" @click="showFullRange">1535–1615年</button>
      </div>
      <ul class="legend">
        <li v-for="(label, type) in typeLabels" :key="type">
          <span
            class="swatch"
            :style="{
              borderColor: markerStyles[type]?.lineColor,
              background: markerStyles[type]?.fillColor,
            }"
          />
          {{ label }}
        </li>
      </ul>
      <p v-if="message" class="message">{{ message }}</p>
      <ol class="order">
        <li v-for="item in events" :key="item.id">{{ item.era }} {{ item.title }}</li>
      </ol>
    </section>
    <div class="frame" :style="{ width: `${frameWidth}px` }">
      <VTimeline
        ref="timeline"
        :events="events"
        :direction="direction"
        :multiline="multiline"
        :selectable="selectable"
        :marker-styles="markerStyles"
        @invalid="onInvalid"
        @click="onClick"
        @select="onSelect"
      >
        <template #default="{ event, formattedStart, formattedEnd, displayIndex, total }">
          <article class="card">
            <strong>{{ chronicle(event).title }}</strong>
            <span>{{ chronicle(event).era }}</span>
            <span>{{ formattedStart }}</span>
            <span v-if="formattedEnd !== formattedStart">{{ formattedEnd }}</span>
            <span v-if="chronicle(event).note">{{ chronicle(event).note }}</span>
            <span v-if="total > 1">{{ displayIndex }}/{{ total }}</span>
          </article>
        </template>
      </VTimeline>
    </div>
  </main>
</template>

<style>
body {
  margin: 0;
  font-family: sans-serif;
  color: #0f172a;
  background: #f8fafc;
}

.host {
  display: grid;
  grid-template-columns: 360px 1fr;
  gap: 16px;
  padding: 16px;
  align-items: start;
}

h1 {
  grid-column: 1 / -1;
  margin: 0;
  font-size: 20px;
}

.note {
  grid-column: 1 / -1;
  margin: 0;
  font-size: 12px;
  color: #475569;
}

.controls {
  display: grid;
  gap: 8px;
}

.row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}

input,
select,
button {
  font: inherit;
}

input[type='text'] {
  min-width: 16em;
}

.selection {
  margin: 0;
  font-size: 12px;
}

.legend {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 12px;
  margin: 0;
  padding: 0;
  list-style: none;
  font-size: 12px;
}

.swatch {
  display: inline-block;
  width: 10px;
  height: 10px;
  margin-right: 4px;
  border: 1px solid;
  border-radius: 50%;
  vertical-align: -1px;
}

.frame {
  height: 720px;
  justify-self: start;
  border: 1px solid #cbd5e1;
  background: #fff;
}

.card {
  display: grid;
  gap: 2px;
  font-size: 12px;
}

.message {
  margin: 0;
  color: #b91c1c;
}

.order {
  max-height: 420px;
  margin: 0;
  padding-left: 2.6em;
  overflow: auto;
  font-size: 12px;
}
</style>
