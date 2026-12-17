import { applyDroneBed, createDroneBed } from "@/lib/audio/drone-bed"
import { createStudioGraph, primeMix } from "@/lib/audio/graph"
import { freshSchedule, releaseSchedule, scheduleStep } from "@/lib/audio/schedule"
import { createGrowl } from "@/lib/audio/growl-voice"
import { createGuitar } from "@/lib/audio/guitar-voice"
import { applyStackTone, createStackNode } from "@/lib/audio/stack-output"
import { createNoiseBuffer } from "@/lib/audio/voices"
import { droneLevel } from "@/lib/music/drone"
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
  const stack = await createStackNode(ctx)
  stack.connect(graph.master)
  applyStackTone(stack, state.stack.tone, 0, false)
  const growl = createGrowl(ctx, graph.master)
  const guitar = createGuitar(ctx, graph.master)
  const drone = createDroneBed(ctx, graph.master, noise)
  applyDroneBed(drone, state.drone, 0, false)
  const memory = freshSchedule()
  memory.stack = stack
  memory.growl = growl
  memory.guitar = guitar
  let time = 0
  let phase = state.drone.phase
  for (const bar of bars) {
    for (let step = 0; step < STEP_COUNT; step += 1) {
      if (state.drone.drift) {
        const levels = state.drone.home.map((home, index) => droneLevel(home, index, phase, true))
        applyDroneBed(drone, { ...state.drone, levels }, time, false)
        phase += 0.08
      }
      scheduleStep(ctx, graph, noise, state, bar, step, time, memory)
      time += stepDurationSeconds(state.bpm)
    }
  }
  releaseSchedule(memory, time)
  return ctx.startRendering()
}
