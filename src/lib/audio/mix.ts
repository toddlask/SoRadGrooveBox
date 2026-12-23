export function taperedGain(volume: number, muted = false): number {
  if (muted) return 0
  const amount = Math.min(1, Math.max(0, volume / 100))
  return amount * amount
}

export const TRACK_TRIM = {
  drums: 1.18,
  bass: 1,
  synth1: 0.92,
  synth2: 0.78,
} as const
