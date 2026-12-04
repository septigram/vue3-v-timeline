// Copyright 2026 STUDIO Septigram
import { describe, expect, it } from 'vitest'
import {
  bandWidth,
  columnCenter,
  scaleColumnWidth,
  slotShrink,
  typeColumns,
} from '../../../src/layout/columns'

describe('UT-COL-01', () => {
  it('type は初出順で、帯がスケール列を超えた分だけスロットから引く', () => {
    expect(typeColumns([
      { type: 'b' },
      { type: 'a' },
      { type: 'b' },
    ])).toEqual(['b', 'a'])
    expect(columnCenter(0, 72)).toBe(64)
    expect(columnCenter(1, 72)).toBe(76)
    expect(columnCenter(0, 56)).toBe(48)
    expect(bandWidth(0)).toBe(0)
    expect(bandWidth(1)).toBe(12)
    expect(bandWidth(6)).toBe(72)
    expect(bandWidth(7)).toBe(84)
    expect(scaleColumnWidth(599)).toBe(56)
    expect(scaleColumnWidth(600)).toBe(72)
    expect(slotShrink(72, 1)).toBe(0)
    expect(slotShrink(72, 6)).toBe(58)
    expect(slotShrink(72, 7)).toBe(70)
    expect(slotShrink(72, 0)).toBe(0)
  })
})
