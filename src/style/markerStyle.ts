// Copyright 2026 STUDIO Septigram
import type { LineStyle, MarkerStyle } from '../types'

export interface ResolvedMarkerStyle {
  size: number
  lineStyle: LineStyle
  lineColor: string
  fillColor: string
  hitSize: number
  strokeDasharray: string | undefined
}

const NAMED_COLORS = new Set([
  'black', 'silver', 'gray', 'white', 'maroon', 'red', 'purple', 'fuchsia',
  'green', 'lime', 'olive', 'yellow', 'navy', 'blue', 'teal', 'aqua',
  'orange', 'transparent', 'currentcolor', 'rebeccapurple',
])

export function supportsCssColor(value: string): boolean {
  const css = (globalThis as { CSS?: { supports?: (property: string, value: string) => boolean } }).CSS
  if (css?.supports && (css.supports('color', '#ffffff') || css.supports('color', 'red'))) {
    return css.supports('color', value)
  }
  return fallbackCssColor(value)
}

export function resolveMarkerStyle(
  style: MarkerStyle | undefined,
  isColor: (value: string) => boolean = supportsCssColor,
): ResolvedMarkerStyle {
  const size = typeof style?.size === 'number' && Number.isFinite(style.size) && style.size >= 4 && style.size <= 48
    ? style.size
    : 12
  const lineStyle = style?.lineStyle === 'solid' || style?.lineStyle === 'dashed' || style?.lineStyle === 'dotted'
    ? style.lineStyle
    : 'solid'
  const lineColor = typeof style?.lineColor === 'string' && isColor(style.lineColor) ? style.lineColor : '#334155'
  const fillColor = typeof style?.fillColor === 'string' && isColor(style.fillColor) ? style.fillColor : '#ffffff'
  return {
    size,
    lineStyle,
    lineColor,
    fillColor,
    hitSize: Math.max(size, 24),
    strokeDasharray: lineStyle === 'dashed' ? '4 3' : lineStyle === 'dotted' ? '1 2' : undefined,
  }
}

function fallbackCssColor(value: string): boolean {
  const color = value.trim()
  if (NAMED_COLORS.has(color.toLowerCase())) return true
  if (/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(color)) return true
  return /^(?:rgb|rgba|hsl|hsla)\(\s*[-\d.]+%?(?:\s*,\s*[-\d.]+%?){2}(?:\s*,\s*[-\d.]+%?)?\s*\)$/i.test(color)
}
