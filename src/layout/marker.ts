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
  const coordinates = spans.flatMap((marker) => [marker.spanTop, marker.spanBottom])
  const axis = compress(coordinates)
  const tree = new Fenwick2D(axis.size)
  const ordered = [...spans].sort((left, right) =>
    left.startMs - right.startMs || left.order - right.order || left.id.localeCompare(right.id))
  const placed = new Map<string, MarkerPlacement>()
  for (const marker of ordered) {
    const xMax = axis.rankAtMost(marker.spanBottom)
    const yMin = axis.rankAtLeast(marker.spanTop)
    const earlier = tree.prefix(xMax, axis.size) - tree.prefix(xMax, yMin - 1)
    const rank = earlier + 1
    placed.set(marker.id, {
      id: marker.id,
      rank,
      offset: rank === 1 ? 0 : marker.radius / rank,
      draw: rank <= marker.radius,
    })
    tree.add(axis.rankOf(marker.spanTop), axis.rankOf(marker.spanBottom))
  }
  return markers.map((marker) => placed.get(marker.id) ?? { id: marker.id, rank: 1, offset: 0, draw: true })
}

function compress(values: readonly number[]): {
  size: number
  rankOf: (value: number) => number
  rankAtMost: (value: number) => number
  rankAtLeast: (value: number) => number
} {
  const sorted = [...new Set(values)].sort((left, right) => left - right)
  const index = new Map(sorted.map((value, position) => [value, position + 1]))
  return {
    size: sorted.length,
    rankOf: (value) => index.get(value) ?? 0,
    rankAtMost: (value) => {
      let low = 0
      let high = sorted.length
      while (low < high) {
        const mid = (low + high) >> 1
        if (sorted[mid] <= value) low = mid + 1
        else high = mid
      }
      return low
    },
    rankAtLeast: (value) => {
      let low = 0
      let high = sorted.length
      while (low < high) {
        const mid = (low + high) >> 1
        if (sorted[mid] < value) low = mid + 1
        else high = mid
      }
      return low + 1
    },
  }
}

class SparseFenwick {
  private readonly data = new Map<number, number>()

  constructor(private readonly size: number) {}

  add(index: number, delta: number): void {
    for (let cursor = index; cursor > 0 && cursor <= this.size; cursor += cursor & -cursor) {
      this.data.set(cursor, (this.data.get(cursor) ?? 0) + delta)
    }
  }

  prefix(index: number): number {
    let sum = 0
    for (let cursor = Math.min(index, this.size); cursor > 0; cursor -= cursor & -cursor) {
      sum += this.data.get(cursor) ?? 0
    }
    return sum
  }
}

class Fenwick2D {
  private readonly rows: SparseFenwick[]

  constructor(private readonly size: number) {
    this.rows = Array.from({ length: size + 1 }, () => new SparseFenwick(size))
  }

  add(x: number, y: number): void {
    for (let cursor = x; cursor > 0 && cursor <= this.size; cursor += cursor & -cursor) {
      this.rows[cursor].add(y, 1)
    }
  }

  prefix(x: number, y: number): number {
    let sum = 0
    for (let cursor = Math.min(x, this.size); cursor > 0; cursor -= cursor & -cursor) {
      sum += this.rows[cursor].prefix(y)
    }
    return sum
  }
}

function arc(x2: number, y2: number, radius: number): string {
  return `A ${num(radius)} ${num(radius)} 0 0 1 ${num(x2)} ${num(y2)}`
}

function num(value: number): string {
  if (!Number.isFinite(value)) return '0'
  return String(Math.round(value * 1000) / 1000)
}
