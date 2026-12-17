import { createStudioGraph, primeMix } from "@/lib/audio/graph"
import { freshSchedule, releaseSchedule, scheduleStep } from "@/lib/audio/schedule"
import { createNoiseBuffer } from "@/lib/audio/voices"
import { exportBars } from "@/lib/export/notes"
import { barDuration, stepDurationSeconds } from "@/lib/music/timing"
import { STEP_COUNT, type StudioState } from "@/lib/music/types"

export const RENDER_RATE = 44100
export const RENDER_TAIL_SECONDS = 0.4

export function mixDuration(state: StudioState): number {
  return barDuration(state.bpm) * exportBars(state).length
}

export async function renderMix(state: StudioState): Promise<AudioBuffer> {
  const bars = exportBars(state)
  const music = mixDuration(state)
  const length = Math.max(1, Math.ceil((music + RENDER_TAIL_SECONDS) * RENDER_RATE))
  const ctx = new OfflineAudioContext(2, length, RENDER_RATE)
  const graph = createStudioGraph(ctx)
  graph.makeup.connect(ctx.destination)
  const noise = createNoiseBuffer(ctx)
  primeMix(graph, state, 0)
  const memory = freshSchedule()
  let time = 0
  for (const bar of bars) {
    for (let step = 0; step < STEP_COUNT; step += 1) {
      scheduleStep(ctx, graph, noise, state, bar, step, time, memory)
      time += stepDurationSeconds(state.bpm)
    }
  }
  releaseSchedule(memory, time)
  return ctx.startRendering()
}
