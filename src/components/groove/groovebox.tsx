"use client"

import { useCallback, useEffect, useReducer, useRef, useState } from "react"
import { CommandIcon, FolderOpenIcon, PlayIcon, SaveIcon, SquareIcon } from "lucide-react"
import { toast } from "sonner"

import { ArpPanel } from "@/components/groove/arp-panel"
import { CommandMenu } from "@/components/groove/command-menu"
import { BpmField, LabeledSlider } from "@/components/groove/controls"
import { DrumRack } from "@/components/groove/drum-rack"
import { COMPUTER_KEYS } from "@/components/groove/piano"
import { SynthPanel } from "@/components/groove/synth-panel"
import ShinyText from "@/components/ShinyText"
import { DotPattern } from "@/components/ui/dot-pattern"
import { Spotlight } from "@/components/ui/spotlight"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { GrooveEngine, type AudioStatus } from "@/lib/audio/engine"
import { createTechno, createTrance, grooveReducer, type GrooveAction } from "@/lib/music/groove"
import { noteName, SCALE_LABELS } from "@/lib/music/harmony"
import { loadGroove, saveGroove } from "@/lib/music/storage"
import type { GrooveState, ScaleId, Waveform } from "@/lib/music/types"

function blocksKeyboardNotes(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  if (target.isContentEditable) return true
  const tag = target.tagName
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || Boolean(target.closest("[data-slot='slider']"))
}

type LiveControls = {
  togglePlay: () => void
  noteOn: (midi: number) => void
  noteOff: (midi: number) => void
  octave: number
  paletteOpen: boolean
}

export function Groovebox() {
  const [state, dispatch] = useReducer(grooveReducer, undefined, createTechno)
  const [playing, setPlaying] = useState(false)
  const [step, setStep] = useState(-1)
  const [audioStatus, setAudioStatus] = useState<AudioStatus>("idle")
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [held, setHeld] = useState<ReadonlySet<number>>(() => new Set())
  const stateRef = useRef<GrooveState | null>(null)
  const heldRef = useRef(new Set<number>())
  const announcedRef = useRef(false)
  const engineRef = useRef<GrooveEngine | null>(null)
  const meterNode = useRef<HTMLDivElement | null>(null)
  const liveRef = useRef<LiveControls>({
    togglePlay: () => {},
    noteOn: () => {},
    noteOff: () => {},
    octave: state.keyboardOctave,
    paletteOpen: false,
  })
  if (stateRef.current == null) stateRef.current = state

  const dispatchGroove = useCallback((action: GrooveAction) => {
    const current = stateRef.current
    if (!current) return
    stateRef.current = grooveReducer(current, action)
    dispatch(action)
  }, [])

  const noteOn = useCallback((midi: number) => {
    if (heldRef.current.has(midi)) return
    heldRef.current.add(midi)
    setHeld(new Set(heldRef.current))
    const engine = engineRef.current
    if (!engine) return
    void engine.ensure().then(() => {
      if (heldRef.current.has(midi)) engine.keyDown(midi)
    }).catch(() => {
      heldRef.current.delete(midi)
      setHeld(new Set(heldRef.current))
      toast.error("Audio could not start")
    })
  }, [])

  const noteOff = useCallback((midi: number) => {
    if (!heldRef.current.has(midi)) return
    heldRef.current.delete(midi)
    setHeld(new Set(heldRef.current))
    engineRef.current?.keyUp(midi)
  }, [])

  const releaseAll = useCallback(() => {
    heldRef.current.clear()
    setHeld(new Set())
    engineRef.current?.releaseKeys()
  }, [])

  const togglePlay = useCallback(() => {
    const engine = engineRef.current
    if (!engine) return
    if (engine.isPlaying()) {
      engine.stop()
      setPlaying(false)
      return
    }
    void engine.start().then(() => {
      setPlaying(true)
    }).catch(() => {
      toast.error("Audio could not start")
    })
  }, [])

  useEffect(() => {
    const engine = new GrooveEngine({
      read: () => {
        const current = stateRef.current
        if (!current) throw new Error("Groove state is not ready")
        return current
      },
      onStep: (next) => setStep(next),
      onStatus: (status) => {
        setAudioStatus(status)
        if (status === "running" && !announcedRef.current) {
          announcedRef.current = true
          toast.success("Audio engine started")
        }
      },
    })
    engineRef.current = engine
    engine.setMeter(meterNode.current)
    return () => {
      engine.shutdown()
      if (engineRef.current === engine) engineRef.current = null
    }
  }, [])

  useEffect(() => {
    liveRef.current = { togglePlay, noteOn, noteOff, octave: state.keyboardOctave, paletteOpen }
  })

  useEffect(() => {
    engineRef.current?.syncSynth()
  }, [state.synth])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault()
        setPaletteOpen((open) => !open)
        return
      }
      if (event.metaKey || event.ctrlKey || event.altKey) return
      if (liveRef.current.paletteOpen || blocksKeyboardNotes(event.target)) return
      if (event.code === "Space") {
        if (event.target instanceof HTMLElement && event.target.closest("button, a")) return
        event.preventDefault()
        liveRef.current.togglePlay()
        return
      }
      if (event.repeat) return
      const key = event.key.toLowerCase()
      if (key === "z" || key === "x") {
        engineRef.current?.releaseKeys()
        heldRef.current.clear()
        setHeld(new Set())
        const direction = key === "z" ? -1 : 1
        dispatchGroove({ type: "keyboard-octave", octave: liveRef.current.octave + direction })
        return
      }
      const semi = COMPUTER_KEYS[key]
      if (semi === undefined) return
      event.preventDefault()
      liveRef.current.noteOn(rootFromOctave(liveRef.current.octave) + semi)
    }
    const onKeyUp = (event: KeyboardEvent) => {
      const semi = COMPUTER_KEYS[event.key.toLowerCase()]
      if (semi === undefined) return
      liveRef.current.noteOff(rootFromOctave(liveRef.current.octave) + semi)
    }
    const onBlur = () => {
      heldRef.current.clear()
      setHeld(new Set())
      engineRef.current?.releaseKeys()
    }
    window.addEventListener("keydown", onKeyDown)
    window.addEventListener("keyup", onKeyUp)
    window.addEventListener("blur", onBlur)
    return () => {
      window.removeEventListener("keydown", onKeyDown)
      window.removeEventListener("keyup", onKeyUp)
      window.removeEventListener("blur", onBlur)
    }
  }, [dispatchGroove])

  function loadPreset(kind: "techno" | "trance") {
    dispatchGroove({ type: "replace", state: kind === "techno" ? createTechno() : createTrance() })
    toast.success(kind === "techno" ? "Techno groove loaded" : "Trance arp loaded")
  }

  function onSave() {
    if (saveGroove(state)) toast.success("Pattern saved on this device")
    else toast.error("Could not save the pattern")
  }

  function onLoad() {
    const saved = loadGroove()
    if (!saved) {
      toast.error("No saved pattern on this device")
      return
    }
    dispatchGroove({ type: "replace", state: saved })
    toast.success("Saved pattern loaded")
  }

  return (
    <div className="relative min-h-dvh overflow-hidden">
      <DotPattern
        width={28}
        height={28}
        cr={1}
        className="text-zinc-600/80 [mask-image:radial-gradient(ellipse_at_top,white,transparent_75%)]"
      />
      <Spotlight className="-top-20 left-0 md:left-32" fill="#e4e4e7" />
      <div className="relative z-10 mx-auto flex w-full max-w-6xl min-w-0 flex-col gap-4 px-3 py-4 sm:px-6 sm:py-6">
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <ShinyText
              text="SONIC RADIATION"
              color="#a1a1aa"
              shineColor="#ffffff"
              speed={5}
              delay={1.4}
              shineWidth={24}
              softness={0.7}
              bands={2}
              angle={115}
              className="font-mono text-[10px] tracking-[0.32em] sm:text-xs"
            />
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-50 sm:text-3xl">
              SoRad Groovebox
            </h1>
          </div>
          <Badge variant="outline" className="border-white/20 bg-white/5 text-zinc-200">
            {noteName(state.root)} {SCALE_LABELS[state.scale]}
          </Badge>
        </header>

        <section className="rack grid min-w-0 gap-3 rounded-2xl p-3 sm:p-4" aria-label="Transport">
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" size="lg" aria-pressed={playing} onClick={togglePlay}>
              {playing ? <SquareIcon /> : <PlayIcon />}
              {playing ? "Stop" : "Play"}
            </Button>
            <Tooltip>
              <TooltipTrigger
                render={<Button type="button" variant="outline" aria-keyshortcuts="Control+K Meta+K" />}
                onClick={() => setPaletteOpen(true)}
              >
                <CommandIcon />
                Commands
              </TooltipTrigger>
              <TooltipContent>Ctrl or Cmd K</TooltipContent>
            </Tooltip>
            <Separator orientation="vertical" className="hidden h-6 sm:block" />
            <Button type="button" variant="outline" onClick={() => loadPreset("techno")}>
              Techno
            </Button>
            <Button type="button" variant="outline" onClick={() => loadPreset("trance")}>
              Trance
            </Button>
            <Button type="button" variant="outline" onClick={onSave} aria-label="Save pattern">
              <SaveIcon />
              Save
            </Button>
            <Button type="button" variant="outline" onClick={onLoad} aria-label="Load saved pattern">
              <FolderOpenIcon />
              Load
            </Button>
          </div>
          <div className="grid items-end gap-3 sm:grid-cols-[minmax(0,1fr)_7rem_minmax(0,1fr)_9rem]">
            <LabeledSlider
              label="Tempo"
              min={60}
              max={180}
              step={1}
              value={state.bpm}
              display={`${state.bpm} BPM`}
              onChange={(bpm) => dispatchGroove({ type: "bpm", bpm })}
            />
            <BpmField bpm={state.bpm} onChange={(bpm) => dispatchGroove({ type: "bpm", bpm })} />
            <LabeledSlider
              label="Swing"
              min={0}
              max={100}
              step={1}
              value={Math.round(state.swing * 100)}
              display={`${Math.round(state.swing * 100)}%`}
              onChange={(swing) => dispatchGroove({ type: "swing", swing: swing / 100 })}
            />
            <div className="grid gap-1.5">
              <span className="text-xs font-medium text-zinc-300">Level</span>
              <div className="flex h-8 items-center" aria-hidden="true">
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    ref={(node) => {
                      meterNode.current = node
                      engineRef.current?.setMeter(node)
                    }}
                    data-level="0"
                    className="h-full w-full origin-left bg-zinc-100"
                    style={{ transform: "scaleX(0)" }}
                  />
                </div>
              </div>
            </div>
          </div>
          <p
            className="font-mono text-[11px] text-zinc-400"
            data-audio-state={audioStatus}
            data-playing={playing ? "true" : "false"}
            data-step={step}
            data-bpm={state.bpm}
          >
            {playing ? `Step ${step + 1} / 16` : "Stopped"} · {state.bpm} BPM ·{" "}
            {audioStatus === "running" ? "audio on" : "audio idle"}
          </p>
        </section>

        <DrumRack
          drums={state.drums}
          mutes={state.mutes}
          currentStep={step}
          onToggle={(drum, index) => dispatchGroove({ type: "toggle-step", drum, step: index })}
          onMute={(drum) => dispatchGroove({ type: "mute", drum })}
        />

        <div className="grid min-w-0 gap-4 lg:grid-cols-2">
          <SynthPanel
            synth={state.synth}
            octave={state.keyboardOctave}
            held={held}
            onWaveform={(waveform: Waveform) => dispatchGroove({ type: "waveform", waveform })}
            onCutoff={(cutoff) => dispatchGroove({ type: "cutoff", cutoff })}
            onResonance={(resonance) => dispatchGroove({ type: "resonance", resonance })}
            onAttack={(attack) => dispatchGroove({ type: "attack", attack })}
            onDecay={(decay) => dispatchGroove({ type: "decay", decay })}
            onSustain={(sustain) => dispatchGroove({ type: "sustain", sustain })}
            onRelease={(release) => dispatchGroove({ type: "release", release })}
            onOctave={(octave) => {
              releaseAll()
              dispatchGroove({ type: "keyboard-octave", octave })
            }}
            onNoteOn={noteOn}
            onNoteOff={noteOff}
          />
          <ArpPanel
            state={state}
            currentStep={step}
            onRoot={(root) => dispatchGroove({ type: "root", root })}
            onScale={(scale: ScaleId) => dispatchGroove({ type: "scale", scale })}
            onDegree={(degree) => dispatchGroove({ type: "degree", degree })}
            onChordSize={(size) => dispatchGroove({ type: "chord-size", size })}
            onSpread={(spread) => dispatchGroove({ type: "spread", spread })}
            onDirection={(direction) => dispatchGroove({ type: "direction", direction })}
            onRate={(rate) => dispatchGroove({ type: "rate", rate })}
            onCycle={(index) => dispatchGroove({ type: "cycle-arp", step: index })}
            onRegenerate={() => dispatchGroove({ type: "regenerate" })}
            onEnabled={(enabled) => dispatchGroove({ type: "arp-enabled", enabled })}
            onOctave={(octave) => dispatchGroove({ type: "arp-octave", octave })}
          />
        </div>

        <p className="max-w-3xl text-xs leading-5 text-zinc-500">
          Keys A through K play the synth, Z and X move the octave, and Space starts or stops.
          Direction and rate rewrite the arp; click a step to cycle its note. Swing delays the
          offbeat 16ths without changing the tempo.
        </p>
        <footer className="pb-2 text-center font-mono text-[10px] tracking-[0.22em] text-zinc-600 uppercase">
          Sonic Radiation · Dallas
        </footer>
      </div>
      <CommandMenu
        open={paletteOpen}
        onOpenChange={setPaletteOpen}
        playing={playing}
        arpEnabled={state.arpEnabled}
        scale={state.scale}
        waveform={state.synth.waveform}
        onTogglePlay={togglePlay}
        onTechno={() => loadPreset("techno")}
        onTrance={() => loadPreset("trance")}
        onSave={onSave}
        onLoad={onLoad}
        onScale={(scale) => dispatchGroove({ type: "scale", scale })}
        onWaveform={(waveform) => dispatchGroove({ type: "waveform", waveform })}
        onRegenerate={() => dispatchGroove({ type: "regenerate" })}
        onToggleArp={() => dispatchGroove({ type: "arp-enabled", enabled: !state.arpEnabled })}
      />
    </div>
  )
}

function rootFromOctave(octave: number): number {
  return (octave + 1) * 12
}
