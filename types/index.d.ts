// Copyright 2026 STUDIO Septigram
import type { DefineComponent, SlotsType } from 'vue'

export type TimeInput = number | Date | string

export type Granularity = 'year' | 'month' | 'day' | 'hour' | 'minute' | 'second'

export type Direction = 'older-top' | 'older-bottom'

export type LineStyle = 'solid' | 'dashed' | 'dotted'

export type ScaleUnit =
  | 'century'
  | 'decade'
  | 'year'
  | 'month3'
  | 'month'
  | 'week'
  | 'day'
  | 'hour3'
  | 'hour'
  | 'minute'
  | 'second'

export interface TimelineEvent {
  id: string
  start: TimeInput | null
  end: TimeInput | null
  granularity: Granularity
  type: string
}

export interface MarkerStyle {
  size?: number
  lineStyle?: LineStyle
  lineColor?: string
  fillColor?: string
}

export interface TimelineSlotProps {
  event: TimelineEvent
  formattedStart: string
  formattedEnd: string
  displayIndex: number
  total: number
}

export type InvalidReason =
  | 'id'
  | 'granularity'
  | 'type'
  | 'parse'
  | 'gap'
  | 'range'
  | 'order'
  | 'duplicate-id'

export interface TimelineInvalid {
  index: number
  id: string | undefined
  reason: InvalidReason
}

export interface VTimelineProps {
  events?: TimelineEvent[]
  direction?: Direction
  markerStyles?: Record<string, MarkerStyle>
}

export interface VTimelineExposed {
  showRange(start: TimeInput, end: TimeInput): void
  setTimezone(timeZone: string): void
}

export type TimelineErrorCode = 'parse' | 'gap' | 'range' | 'empty' | 'order' | 'timezone'

export declare class TimelineError extends Error {
  readonly code: TimelineErrorCode
  constructor(code: TimelineErrorCode)
}

export declare const VTimeline: DefineComponent<
  VTimelineProps,
  VTimelineExposed,
  unknown,
  {},
  {},
  {},
  {},
  { invalid: (payload: TimelineInvalid) => void; click: (event: TimelineEvent) => void },
  string,
  VTimelineProps,
  VTimelineProps,
  unknown,
  SlotsType<{ default: TimelineSlotProps }>
>
