"use client"

import { useEffect, useRef, useState } from "react"

import { GrooveEngine, type StepHandler } from "@/lib/audio/engine"
import { KIT_PIECES, type DrumTrack, type StudioState, type SynthTrack, type TrackId } from "@/lib/studio"

function drumActiveSteps(track: DrumTrack): boolean[] {
  const voices = track.patterns[track.pattern].voices
  return voices.Kick.steps.map((_, step) => KIT_PIECES.some((piece) => voices[piece].steps[step]))
}

function synthActiveSteps(track: SynthTrack): boolean[] {
  return track.patterns[track.pattern].steps
}

function syncActiveSteps(engine: GrooveEngine, state: StudioState): void {
  engine.setActiveSteps("drums", drumActiveSteps(state.drums))
  engine.setActiveSteps("bass", synthActiveSteps(state.bass))
  engine.setActiveSteps("synth1", synthActiveSteps(state.synth1))
  engine.setActiveSteps("synth2", synthActiveSteps(state.synth2))
}

export function useGrooveEngine(
  state: StudioState,
  onTransport: (playing: boolean, playhead: number) => void,
) {
  const engineRef = useRef<GrooveEngine | null>(null)
  const onTransportRef = useRef(onTransport)
  const [playhead, setPlayhead] = useState(-1)
  const [meter, setMeter] = useState(0)
  const [drumsMeter, setDrumsMeter] = useState(0)
  const [bassMeter, setBassMeter] = useState(0)
  const [synth1Meter, setSynth1Meter] = useState(0)

  onTransportRef.current = onTransport

  useEffect(() => {
    const engine = new GrooveEngine()
    engineRef.current = engine
    const unsubTransport = engine.subscribeTransport((playing, nextPlayhead) => {
      setPlayhead(nextPlayhead)
      onTransportRef.current(playing, nextPlayhead)
    })
    const unsubMeter = engine.subscribeMeter(setMeter)
    const unsubDrumsMeter = engine.subscribeDrumsMeter(setDrumsMeter)
    const unsubBassMeter = engine.subscribeBassMeter(setBassMeter)
    const unsubSynth1Meter = engine.subscribeSynth1Meter(setSynth1Meter)
    return () => {
      unsubTransport()
      unsubMeter()
      unsubDrumsMeter()
      unsubBassMeter()
      unsubSynth1Meter()
      engine.dispose()
      engineRef.current = null
    }
  }, [])

  useEffect(() => {
    const engine = engineRef.current
    if (!engine) return
    engine.setBpm(state.bpm)
    engine.setLoop(state.loop)
    engine.setVolume(state.volume)
    engine.setMuted(state.muted)
    engine.setStudioState(state)
    syncActiveSteps(engine, state)
  }, [state])

  return {
    play: () => {
      void engineRef.current?.play()
    },
    stop: () => {
      engineRef.current?.stop()
    },
    onStep: (track: TrackId, handler: StepHandler | null) => {
      engineRef.current?.onStep(track, handler)
    },
    playhead,
    meter,
    drumsMeter,
    bassMeter,
    synth1Meter,
    engineRef,
  }
}
