// Copyright 2026 STUDIO Septigram
import { describe, expect, it } from 'vitest'
import { resolveMarkerStyle } from '../../../src/style/markerStyle'

const accept = (value: string) => value === '#112233' || value === 'rgb(1, 2, 3)' || value === 'blue'

describe('UT-STYLE-01', () => {
  it('範囲外のフィールドだけ既定値に戻し、ヒット直径は size と 24 の大きい方にする', () => {
    expect(resolveMarkerStyle(undefined, accept)).toEqual({
      size: 12,
      lineStyle: 'solid',
      lineColor: '#334155',
      fillColor: '#ffffff',
      hitSize: 24,
      strokeDasharray: undefined,
    })
    expect(resolveMarkerStyle({
      size: 3,
      lineStyle: 'wavy' as 'solid',
      lineColor: 'nope',
      fillColor: '#112233',
    }, accept)).toMatchObject({
      size: 12,
      lineStyle: 'solid',
      lineColor: '#334155',
      fillColor: '#112233',
      hitSize: 24,
    })
    expect(resolveMarkerStyle({ size: 30, lineStyle: 'dashed', lineColor: 'blue' }, accept)).toMatchObject({
      size: 30,
      lineStyle: 'dashed',
      lineColor: 'blue',
      fillColor: '#ffffff',
      hitSize: 30,
      strokeDasharray: '4 3',
    })
    expect(resolveMarkerStyle({ size: Number.NaN, lineStyle: 'dotted' }, accept).strokeDasharray).toBe('1 2')
  })
})
