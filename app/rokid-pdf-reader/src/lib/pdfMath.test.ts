import { describe, expect, it } from 'vitest'
import { getSupersample, getTargetSize } from './pdfMath'

describe('getSupersample', () => {
  it('returns 2.0 at small zoom', () => {
    expect(getSupersample(0.8)).toBe(2.0)
  })

  it('returns 1.4 in mid zoom range', () => {
    expect(getSupersample(0.85)).toBe(1.4)
  })

  it('returns 1.0 at high zoom', () => {
    expect(getSupersample(1.0)).toBe(1.0)
  })
})

describe('getTargetSize', () => {
  it('uses safe dimensions and quality for safe pages', () => {
    const target = getTargetSize(true, 1.0)
    expect(target).toEqual({
      maxWidth: 900,
      maxHeight: 1300,
      quality: 76,
      safe: true,
    })
  })

  it('uses normal dimensions and quality for normal pages', () => {
    const target = getTargetSize(false, 1.0)
    expect(target).toEqual({
      maxWidth: 1500,
      maxHeight: 2200,
      quality: 86,
      safe: false,
    })
  })

  it('enforces minimum dimensions', () => {
    const safeTarget = getTargetSize(true, 0.1)
    const normalTarget = getTargetSize(false, 0.1)
    expect(safeTarget.maxWidth).toBe(320)
    expect(safeTarget.maxHeight).toBe(480)
    expect(normalTarget.maxWidth).toBe(640)
    expect(normalTarget.maxHeight).toBe(900)
  })
})