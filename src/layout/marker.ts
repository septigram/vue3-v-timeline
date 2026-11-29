// Copyright 2026 STUDIO Septigram

export interface MarkerDraft {
  id: string
  startMs: number
  order: number
  top: number
  bottom: number
  radius: number
}

export interface MarkerPlacement {
  id: string
  rank: number
  offset: number
  draw: boolean
}

export function markerPath(cx: number, top: number, bottom: number, radius: number): string {
  const left = cx - radius
  const right = cx + radius
  const upper = arc(right, top, radius)
  const lower = arc(left, bottom, radius)
  return `M ${num(left)} ${num(top)} ${upper} L ${num(right)} ${num(bottom)} ${lower} Z`
}

export function placeMarkerOffsets(markers: readonly MarkerDraft[]): MarkerPlacement[] {
  const spans = markers.map((marker) => ({
    ...marker,
    spanTop: marker.top - marker.radius,
    spanBottom: marker.bottom + marker.radius,
  }))
  const sweep = [...spans].sort((left, right) =>
    left.spanTop - right.spanTop || left.startMs - right.startMs || left.order - right.order)
  const components: typeof sweep[] = []
  let current: typeof sweep = []
  let end = Number.NEGATIVE_INFINITY
  for (const marker of sweep) {
    if (current.length > 0 && marker.spanTop <= end) {
      current.push(marker)
      end = Math.max(end, marker.spanBottom)
    } else {
      if (current.length > 0) components.push(current)
      current = [marker]
      end = marker.spanBottom
    }
  }
  if (current.length > 0) components.push(current)

  const placed = new Map<string, MarkerPlacement>()
  for (const component of components) {
    const ordered = [...component].sort((left, right) =>
      left.startMs - right.startMs || left.order - right.order)
    ordered.forEach((marker, index) => {
      const rank = index + 1
      placed.set(marker.id, {
        id: marker.id,
        rank,
        offset: rank === 1 ? 0 : marker.radius / rank,
        draw: rank <= marker.radius,
      })
    })
  }
  return markers.map((marker) => placed.get(marker.id) ?? { id: marker.id, rank: 1, offset: 0, draw: true })
}

function arc(x2: number, y2: number, radius: number): string {
  return `A ${num(radius)} ${num(radius)} 0 0 1 ${num(x2)} ${num(y2)}`
}

function num(value: number): string {
  if (!Number.isFinite(value)) return '0'
  return String(Math.round(value * 1000) / 1000)
}
