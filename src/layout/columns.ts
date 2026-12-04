// Copyright 2026 STUDIO Septigram
export function typeColumns(events: readonly { type: string }[]): string[] {
  const seen = new Set<string>()
  const columns: string[] = []
  for (const event of events) {
    if (seen.has(event.type)) continue
    seen.add(event.type)
    columns.push(event.type)
  }
  return columns
}

export function columnCenter(index: number, scaleWidth: number): number {
  return scaleWidth - 8 + 12 * index
}

export function bandWidth(count: number): number {
  return 12 * count
}

export function bandRight(scaleWidth: number, typeCount: number): number {
  if (typeCount <= 0) return scaleWidth
  return columnCenter(typeCount - 1, scaleWidth) + 6
}

export function scaleColumnWidth(componentWidth: number): number {
  return componentWidth < 600 ? 56 : 72
}

export function slotShrink(scaleWidth: number, typeCount: number): number {
  return Math.max(0, bandRight(scaleWidth, typeCount) - scaleWidth)
}

export function leftDrawWidth(componentWidth: number, typeCount: number, multiline: boolean): number {
  const scale = scaleColumnWidth(componentWidth)
  if (!multiline) return scale
  return Math.max(scale, bandRight(scale, typeCount))
}

export function slotRegionWidth(componentWidth: number, leftWidth: number): number {
  return Math.max(0, componentWidth - leftWidth - 12)
}

export function multilineContentWidth(slotWidth: number): number {
  return Math.max(0, slotWidth - 30)
}
