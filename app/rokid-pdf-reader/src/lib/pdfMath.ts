export const SAFE_BASE_W = 900
export const SAFE_BASE_H = 1300
export const NORMAL_BASE_W = 1500
export const NORMAL_BASE_H = 2200

export type TargetSize = {
  maxWidth: number
  maxHeight: number
  quality: number
  safe: boolean
}

export function getTargetSize(safe: boolean, zoom: number): TargetSize {
  if (safe) {
    return {
      maxWidth: Math.max(320, Math.round(SAFE_BASE_W * zoom)),
      maxHeight: Math.max(480, Math.round(SAFE_BASE_H * zoom)),
      quality: 76,
      safe: true,
    }
  }

  return {
    maxWidth: Math.max(640, Math.round(NORMAL_BASE_W * zoom)),
    maxHeight: Math.max(900, Math.round(NORMAL_BASE_H * zoom)),
    quality: 86,
    safe: false,
  }
}

export function getSupersample(zoom: number): number {
  if (zoom <= 0.8) return 2.0
  if (zoom <= 0.9) return 1.4
  return 1.0
}