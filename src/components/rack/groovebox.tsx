"use client"

import {
  useEffect,
  useMemo,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react"

import {
  Fader,
  HwButton,
  Knob,
  Led,
  Pad,
  SevenSeg,
  SlideSwitch,
  Stepper,
} from "@/components/rack/controls"
import {
  BANKS,
  BASS_KEYS,
  KIT808_VOICES,
  KIT909_VOICES,
  SIDEBAR,
  clamp,
  createDefaultState,
  type BassState,
  type Kit808State,
  type Kit909State,
  type MixState,
  type PatternModule,
  type RackState,
  type SidebarAction,
  type Theme,
} from "@/lib/rack"

const DESIGN_W = 1152
const DESIGN_H = 864
const BASS_LABELS = ["TUNE", "CUTOFF", "RESO", "ENV.MOD", "DECAY", "ACCENT"] as const
const KEY_BLACK = new Set([1, 3, 6, 8, 10])
const KIT808_TOP = [
  "LEVEL",
  "TONE",
  "DECAY",
  "LEVEL",
  "LEVEL",
  "LEVEL",
  "LEVEL",
  "LEVEL",
  "LEVEL",
  "SNAPPY",
] as const
const KIT909_TOP = ["LEVEL", "ATT", "TONE", "HT", "RS", "CP", "CC", "RC"] as const
const KIT909_BOT = ["DEC", "SNAP", "DEC", "DEC", "DEC", "DEC", "TUNE", "SNAP"] as const
const PCF_SLIDERS = ["FREQ", "Q", "AMT", "DEC"] as const
const MIX_INSERTS = ["dist", "pcf", "comp"] as const

function toggleAt(list: boolean[], index: number): boolean[] {
  return list.map((value, i) => (i === index ? !value : value))
}

export function Groovebox() {
  const [state, setState] = useState<RackState>(createDefaultState)
  const [scale, setScale] = useState(1)

  useEffect(() => {
    const fit = () => {
      const next = Math.min(window.innerWidth / DESIGN_W, window.innerHeight / DESIGN_H)
      setScale(Math.max(0.42, next))
    }
    fit()
    window.addEventListener("resize", fit)
    return () => window.removeEventListener("resize", fit)
  }, [])

  useEffect(() => {
    document.documentElement.dataset.rack = state.theme
  }, [state.theme])

  useEffect(() => {
    if (state.transport === "stop") return
    const ms = Math.max(40, 60000 / state.tempo / 4)
    const id = window.setInterval(() => {
      setState((current) => ({
        ...current,
        playhead: (current.playhead + 1) % current.length,
        meters: [
          0.35 + Math.random() * 0.5,
          0.32 + Math.random() * 0.5,
        ],
      }))
    }, ms)
    return () => window.clearInterval(id)
  }, [state.transport, state.tempo, state.length])

  useEffect(() => {
    if (!state.toast) return
    const id = window.setTimeout(() => {
      setState((current) => ({ ...current, toast: null }))
    }, 1800)
    return () => window.clearTimeout(id)
  }, [state.toast])

  const playing = state.transport !== "stop"

  const setTheme = (theme: Theme) => {
    if (theme === "silver") {
      setState((s) => ({
        ...s,
        toast: "Silver theme coming next — Dark CSS/SVG preview",
      }))
      return
    }
    setState((s) => ({ ...s, theme: "dark" }))
  }

  const bump = (key: "tempo" | "bar" | "start" | "length", value: number) =>
    setState((s) => ({ ...s, [key]: value }))

  const updatePattern = (index: number, patch: Partial<PatternModule>) =>
    setState((s) => {
      const patterns = s.patterns.map((item, i) =>
        i === index ? { ...item, ...patch } : item,
      ) as RackState["patterns"]
      return { ...s, patterns }
    })

  const updateBass = (index: 0 | 1, patch: Partial<BassState>) =>
    setState((s) => {
      const bass: RackState["bass"] = [...s.bass]
      bass[index] = { ...bass[index], ...patch }
      return { ...s, bass }
    })

  const updateMix = (index: number, patch: Partial<MixState>) =>
    setState((s) => {
      const mix = s.mix.map((item, i) =>
        i === index ? { ...item, ...patch } : item,
      ) as RackState["mix"]
      return { ...s, mix }
    })

  const onSidebar = (action: SidebarAction) => {
    if (action === "RESET") {
      setState((current) => ({ ...createDefaultState(), theme: current.theme }))
      return
    }
    setState((s) => ({
      ...s,
      sidebar: action,
      toast: `${action} · UI-only preview`,
    }))
  }

  const rows = useMemo(
    () =>
      [0, 1, 2, 3].map((index) => (
        <RackRow
          key={index}
          index={index}
          state={state}
          playing={playing}
          updatePattern={updatePattern}
          updateBass={updateBass}
          updateMix={updateMix}
          setState={setState}
        />
      )),
    [playing, state],
  )

  return (
    <div className="stage">
      <div
        className="rack-shell"
        style={{ width: DESIGN_W * scale, height: DESIGN_H * scale }}
      >
        <div
          className="rack"
          data-theme={state.theme}
          style={{ transform: `scale(${scale})` }}
        >
          <Header
            state={state}
            setTheme={setTheme}
            bump={bump}
            setState={setState}
          />
          {rows}
          <MasterColumn state={state} setState={setState} />
          <Sidebar active={state.sidebar} onAction={onSidebar} />
        </div>
      </div>
      {state.toast ? <div className="toast">{state.toast}</div> : null}
    </div>
  )
}

function Header({
  state,
  setTheme,
  bump,
  setState,
}: {
  state: RackState
  setTheme: (theme: Theme) => void
  bump: (key: "tempo" | "bar" | "start" | "length", value: number) => void
  setState: Dispatch<SetStateAction<RackState>>
}) {
  return (
    <header className="header plate">
      <Fader
        label="SWING"
        value={state.swing}
        orientation="x"
        onChange={(swing) => setState((s) => ({ ...s, swing }))}
      />
      <Stepper
        label="TEMPO"
        value={state.tempo}
        digits={3}
        min={40}
        max={240}
        onChange={(tempo) => bump("tempo", tempo)}
      />
      <div className="mode-block">
        <button
          type="button"
          className="mode-hit"
          onClick={() => setState((s) => ({ ...s, songMode: false }))}
        >
          <Led on={!state.songMode} />
          <span className="silk">PATTERN</span>
        </button>
        <button
          type="button"
          className="mode-hit"
          onClick={() => setState((s) => ({ ...s, songMode: true }))}
        >
          <Led on={state.songMode} />
          <span className="silk">SONG MODE</span>
        </button>
      </div>
      <div className="transport">
        <HwButton
          className="icon"
          on={state.transport === "play"}
          title="Play"
          onClick={() => setState((s) => ({ ...s, transport: "play" }))}
        >
          ▶
        </HwButton>
        <HwButton
          className="icon"
          title="Rewind"
          onClick={() => setState((s) => ({ ...s, playhead: 0, bar: 0 }))}
        >
          ⏮
        </HwButton>
        <HwButton
          className="icon"
          on={false}
          title="Stop"
          onClick={() =>
            setState((s) => ({ ...s, transport: "stop", playhead: 0 }))
          }
        >
          ■
        </HwButton>
        <HwButton
          className="icon"
          title="Fast forward"
          onClick={() =>
            setState((s) => ({
              ...s,
              playhead: (s.playhead + 4) % s.length,
            }))
          }
        >
          ⏭
        </HwButton>
        <HwButton
          className="icon rec"
          on={state.transport === "record"}
          title="Record"
          onClick={() => setState((s) => ({ ...s, transport: "record" }))}
        >
          ●
        </HwButton>
      </div>
      <Stepper
        label="BAR"
        value={state.bar}
        digits={1}
        min={0}
        max={8}
        onChange={(bar) => bump("bar", bar)}
      />
      <button
        type="button"
        className="loop-hit"
        onClick={() => setState((s) => ({ ...s, loop: !s.loop }))}
      >
        <span className="silk">LOOP</span>
        <Led on={state.loop} />
      </button>
      <Stepper
        label="START"
        value={state.start}
        digits={1}
        min={1}
        max={16}
        onChange={(start) => bump("start", start)}
      />
      <Stepper
        label="LENGTH"
        value={state.length}
        digits={2}
        min={1}
        max={16}
        onChange={(length) => bump("length", length)}
      />
      <div className="header-spacer" />
      <div className="theme-stack">
        <HwButton on onClick={() => setTheme("dark")}>
          DARK
        </HwButton>
        <HwButton on={false} onClick={() => setTheme("silver")}>
          SILVER
        </HwButton>
      </div>
      <div className="brand">
        <span>SoRad</span>
        <span>Groovebox</span>
      </div>
    </header>
  )
}

function RackRow({
  index,
  state,
  playing,
  updatePattern,
  updateBass,
  updateMix,
  setState,
}: {
  index: number
  state: RackState
  playing: boolean
  updatePattern: (index: number, patch: Partial<PatternModule>) => void
  updateBass: (index: 0 | 1, patch: Partial<BassState>) => void
  updateMix: (index: number, patch: Partial<MixState>) => void
  setState: Dispatch<SetStateAction<RackState>>
}) {
  return (
    <>
      <PatternBank
        module={state.patterns[index]}
        onChange={(patch) => updatePattern(index, patch)}
      />
      {index < 2 ? (
        <BassRack
          bass={state.bass[index as 0 | 1]}
          onChange={(patch) => updateBass(index as 0 | 1, patch)}
        />
      ) : index === 2 ? (
        <Kit808
          kit={state.kit808}
          playhead={playing ? state.playhead : -1}
          onChange={(kit808) => setState((s) => ({ ...s, kit808 }))}
        />
      ) : (
        <Kit909
          kit={state.kit909}
          playhead={playing ? state.playhead : -1}
          onChange={(kit909) => setState((s) => ({ ...s, kit909 }))}
        />
      )}
      <MixStrip mix={state.mix[index]} onChange={(patch) => updateMix(index, patch)} />
    </>
  )
}

function PatternBank({
  module,
  onChange,
}: {
  module: PatternModule
  onChange: (patch: Partial<PatternModule>) => void
}) {
  return (
    <section className="pattern plate">
      <div className="pattern-head">
        <Led bar on={module.lit} />
        <span className="silk title">PATTERN</span>
      </div>
      <div className="pattern-grid">
        {Array.from({ length: 8 }, (_, i) => (
          <HwButton
            key={i}
            on={module.selected === i + 1}
            onClick={() => onChange({ selected: i + 1, lit: true })}
          >
            {i + 1}
          </HwButton>
        ))}
      </div>
      <div className="bank-grid">
        {BANKS.map((bank) => (
          <HwButton
            key={bank}
            on={module.bank === bank}
            onClick={() => onChange({ bank })}
          >
            {bank}
          </HwButton>
        ))}
      </div>
      <div className="pattern-foot">
        <HwButton on={module.swing} onClick={() => onChange({ swing: !module.swing })}>
          SWING
        </HwButton>
        <div className="mini-step">
          <HwButton
            className="tiny"
            onClick={() => onChange({ length: clamp(module.length - 1, 1, 16) })}
          >
            −
          </HwButton>
          <SevenSeg value={module.length} digits={2} label="Pattern length" />
          <HwButton
            className="tiny"
            onClick={() => onChange({ length: clamp(module.length + 1, 1, 16) })}
          >
            +
          </HwButton>
        </div>
      </div>
    </section>
  )
}

function BassRack({
  bass,
  onChange,
}: {
  bass: BassState
  onChange: (patch: Partial<BassState>) => void
}) {
  return (
    <section className="instrument bass plate">
      <div className="bass-top">
        <SlideSwitch
          value={bass.waveform}
          onChange={(waveform) => onChange({ waveform })}
        />
        {BASS_LABELS.map((label, i) => (
          <Knob
            key={label}
            label={label}
            value={bass.knobs[i]}
            onChange={(value) => {
              const knobs = [...bass.knobs] as BassState["knobs"]
              knobs[i] = value
              onChange({ knobs })
            }}
          />
        ))}
        <div className="edit-step">
          <span className="silk">EDIT STEP</span>
          <SevenSeg value={bass.editStep} digits={1} label="Edit step" />
        </div>
      </div>
      <div className="bass-bottom">
        <div className="pitch-col">
          <HwButton
            on={bass.pitchMode}
            onClick={() => onChange({ pitchMode: !bass.pitchMode })}
          >
            PITCH MODE
          </HwButton>
          <HwButton
            onClick={() =>
              onChange({
                keys: Array.from({ length: BASS_KEYS }, () => false),
              })
            }
          >
            CLEAR
          </HwButton>
        </div>
        <div className="keys">
          {Array.from({ length: BASS_KEYS }, (_, i) => (
            <button
              key={i}
              type="button"
              className={`key ${KEY_BLACK.has(i) ? "black" : "white"}`}
              aria-label={`Step key ${i + 1}`}
              aria-pressed={bass.keys[i]}
              data-on={bass.keys[i] ? "true" : "false"}
              onClick={() =>
                onChange({
                  keys: toggleAt(bass.keys, i),
                  editStep: i + 1,
                })
              }
            >
              <Led on={bass.keys[i]} />
            </button>
          ))}
        </div>
        <div className="bass-side">
          <div className="oct-row">
            <Led on={bass.octDown} />
            <Led on={bass.octUp} />
            <Led on={bass.accent} />
            <Led on={bass.slide} />
          </div>
          <div className="oct-row">
            <HwButton
              on={bass.octDown}
              onClick={() => onChange({ octDown: !bass.octDown, octUp: false })}
            >
              DOWN
            </HwButton>
            <HwButton
              on={bass.octUp}
              onClick={() => onChange({ octUp: !bass.octUp, octDown: false })}
            >
              UP
            </HwButton>
            <HwButton
              on={bass.accent}
              onClick={() => onChange({ accent: !bass.accent })}
            >
              ACCENT
            </HwButton>
            <HwButton
              on={bass.slide}
              onClick={() => onChange({ slide: !bass.slide })}
            >
              SLIDE
            </HwButton>
          </div>
          <div className="step-nav">
            <HwButton
              onClick={() =>
                onChange({ editStep: clamp(bass.editStep - 1, 1, 16) })
              }
            >
              BACK
            </HwButton>
            <HwButton
              onClick={() =>
                onChange({ editStep: clamp(bass.editStep + 1, 1, 16) })
              }
            >
              STEP
            </HwButton>
          </div>
        </div>
      </div>
    </section>
  )
}

function Kit808({
  kit,
  playhead,
  onChange,
}: {
  kit: Kit808State
  playhead: number
  onChange: (kit: Kit808State) => void
}) {
  const setTop = (index: number, value: number) => {
    const top = [...kit.top]
    top[index] = value
    onChange({ ...kit, top })
  }
  return (
    <section className="instrument kit808 plate">
      <div className="kit-main">
        <div className="kit-knobs">
          <div className="knob-row">
            {KIT808_TOP.map((label, i) => (
              <Knob
                key={`${label}-${i}`}
                label={label}
                size="sm"
                value={kit.top[i]}
                onChange={(value) => setTop(i, value)}
              />
            ))}
          </div>
          <div className="kit-mid">
            {(["TONE", "DECAY", "SNAPPY"] as const).map((label, i) => (
              <Knob
                key={label}
                label={label}
                size="sm"
                value={kit.midKnobs[i]}
                onChange={(value) => {
                  const midKnobs = [...kit.midKnobs] as Kit808State["midKnobs"]
                  midKnobs[i] = value
                  onChange({ ...kit, midKnobs })
                }}
              />
            ))}
            <div className="voice-switches">
              {(["LC", "MC", "HC", "CL", "MA"] as const).map((label, i) => (
                <HwButton
                  key={label}
                  className="switch"
                  on={kit.switches[i]}
                  onClick={() => {
                    const switches = [...kit.switches] as Kit808State["switches"]
                    switches[i] = !switches[i]
                    onChange({ ...kit, switches })
                  }}
                >
                  {label}
                </HwButton>
              ))}
            </div>
            {(["DECAY", "DECAY"] as const).map((label, i) => (
              <Knob
                key={`${label}-end-${i}`}
                label={label}
                size="sm"
                value={kit.midKnobs[i + 3]}
                onChange={(value) => {
                  const midKnobs = [...kit.midKnobs] as Kit808State["midKnobs"]
                  midKnobs[i + 3] = value
                  onChange({ ...kit, midKnobs })
                }}
              />
            ))}
          </div>
          <div className="voice-strip">
            {KIT808_VOICES.map((voice, i) => (
              <button
                key={voice}
                type="button"
                className="voice-name"
                data-on={kit.voice === i ? "true" : "false"}
                onClick={() => onChange({ ...kit, voice: i })}
              >
                {voice}
              </button>
            ))}
          </div>
        </div>
        <VoiceDial
          voice={kit.voice}
          onChange={(voice) => onChange({ ...kit, voice })}
        />
      </div>
      <div className="seq">
        {kit.steps.map((on, i) => (
          <Pad
            key={i}
            on={on}
            playhead={playhead === i}
            label={`808 step ${i + 1}`}
            onClick={() => onChange({ ...kit, steps: toggleAt(kit.steps, i) })}
          />
        ))}
      </div>
    </section>
  )
}

function VoiceDial({
  voice,
  onChange,
}: {
  voice: number
  onChange: (voice: number) => void
}) {
  const angle = -150 + (voice / 11) * 300
  return (
    <div className="dial-wrap">
      {KIT808_VOICES.map((label, i) => {
        const a = ((-150 + (i / 11) * 300) * Math.PI) / 180
        const x = 50 + Math.cos(a) * 42
        const y = 52 + Math.sin(a) * 42
        return (
          <span
            key={label}
            className="dial-label"
            style={{ left: `${x}%`, top: `${y}%` }}
          >
            {label}
          </span>
        )
      })}
      <button
        type="button"
        className="dial"
        aria-label="808 voice selector"
        onClick={() => onChange((voice + 1) % KIT808_VOICES.length)}
      >
        <svg viewBox="0 0 64 64" aria-hidden="true">
          <circle cx="32" cy="32" r="30" fill="#2c3036" />
          <circle cx="32" cy="32" r="26" fill="#c5c9d0" />
          <circle cx="32" cy="32" r="26" fill="none" stroke="#f4f6f8" strokeWidth="1" opacity="0.5" />
          {Array.from({ length: 12 }, (_, i) => {
            const a = ((-150 + (i / 11) * 300) * Math.PI) / 180
            return (
              <line
                key={i}
                x1={32 + Math.cos(a) * 20}
                y1={32 + Math.sin(a) * 20}
                x2={32 + Math.cos(a) * 24}
                y2={32 + Math.sin(a) * 24}
                stroke="#3a3e46"
                strokeWidth="1.2"
              />
            )
          })}
          <g transform={`rotate(${angle} 32 32)`}>
            <rect x="30.4" y="8" width="3.2" height="14" rx="1.2" fill="#1a1c20" />
          </g>
        </svg>
      </button>
    </div>
  )
}

function Kit909({
  kit,
  playhead,
  onChange,
}: {
  kit: Kit909State
  playhead: number
  onChange: (kit: Kit909State) => void
}) {
  return (
    <section className="instrument kit909 plate">
      <div className="kit909-main">
        <div className="flam-col">
          <HwButton on={kit.ac} onClick={() => onChange({ ...kit, ac: !kit.ac })}>
            AC
          </HwButton>
          <HwButton
            on={kit.flam}
            onClick={() => onChange({ ...kit, flam: !kit.flam })}
          >
            FLAM
          </HwButton>
        </div>
        <div className="kit909-knobs">
          <div className="knob-row">
            {KIT909_TOP.map((label, i) => (
              <Knob
                key={`top-${label}-${i}`}
                label={label}
                size="sm"
                value={kit.top[i]}
                onChange={(value) => {
                  const top = [...kit.top]
                  top[i] = value
                  onChange({ ...kit, top })
                }}
              />
            ))}
          </div>
          <div className="knob-row">
            {KIT909_BOT.map((label, i) => (
              <Knob
                key={`bot-${label}-${i}`}
                label={label}
                size="sm"
                value={kit.bottom[i]}
                onChange={(value) => {
                  const bottom = [...kit.bottom]
                  bottom[i] = value
                  onChange({ ...kit, bottom })
                }}
              />
            ))}
          </div>
          <div className="voice-strip wide">
            {KIT909_VOICES.map((voice) => (
              <span key={voice} className="voice-name static">
                {voice}
              </span>
            ))}
          </div>
        </div>
      </div>
      <div className="seq">
        {kit.steps.map((on, i) => (
          <Pad
            key={i}
            on={on}
            playhead={playhead === i}
            label={`909 step ${i + 1}`}
            onClick={() => onChange({ ...kit, steps: toggleAt(kit.steps, i) })}
          />
        ))}
      </div>
    </section>
  )
}

function MixStrip({
  mix,
  onChange,
}: {
  mix: MixState
  onChange: (patch: Partial<MixState>) => void
}) {
  return (
    <section className="mix plate">
      <div className="mix-head">
        <Led bar on={mix.enabled} />
        <button
          type="button"
          className="silk title mix-enable"
          onClick={() => onChange({ enabled: !mix.enabled })}
        >
          MIX
        </button>
      </div>
      <div className="mix-knobs">
        <Knob label="PAN" size="sm" value={mix.pan} onChange={(pan) => onChange({ pan })} />
        <Knob
          label="DELAY"
          size="sm"
          value={mix.delay}
          onChange={(delay) => onChange({ delay })}
        />
      </div>
      <Fader
        label=""
        value={mix.level}
        orientation="y"
        onChange={(level) => onChange({ level })}
      />
      <div className="inserts">
        {MIX_INSERTS.map((insert) => (
          <HwButton
            key={insert}
            on={mix[insert]}
            onClick={() => onChange({ [insert]: !mix[insert] })}
          >
            {insert.toUpperCase()}
          </HwButton>
        ))}
      </div>
    </section>
  )
}

function Meter({
  level,
  labels,
}: {
  level: number
  labels: "left" | "right"
}) {
  const marks = ["CLIP", "-6", "-12", "-24", "-36"]
  return (
    <div className={`meter meter-${labels}`}>
      {marks.map((mark, i) => (
        <div key={mark} className="meter-row">
          {labels === "left" ? <span className="silk">{mark}</span> : null}
          <i data-on={level > 1 - (i + 1) * 0.18 ? "true" : "false"} />
          {labels === "right" ? <span className="silk">{mark}</span> : null}
        </div>
      ))}
    </div>
  )
}

function MasterColumn({
  state,
  setState,
}: {
  state: RackState
  setState: Dispatch<SetStateAction<RackState>>
}) {
  return (
    <aside className="master-col">
      <section className="fx plate master">
        <span className="silk title">MASTER</span>
        <div className="master-body">
          <Meter level={state.meters[0]} labels="left" />
          <Fader
            label=""
            value={state.master}
            orientation="y"
            onChange={(master) => setState((s) => ({ ...s, master }))}
          />
          <Meter level={state.meters[1]} labels="right" />
        </div>
        <HwButton
          on={state.masterComp}
          onClick={() => setState((s) => ({ ...s, masterComp: !s.masterComp }))}
        >
          COMP
        </HwButton>
      </section>
      <section className="fx plate pcf">
        <div className="fx-head">
          <Led bar on={state.pcfOn} />
          <button
            type="button"
            className="silk title"
            onClick={() => setState((s) => ({ ...s, pcfOn: !s.pcfOn }))}
          >
            PCF
          </button>
        </div>
        <div className="pcf-top">
          <Stepper
            label="PATTERN"
            value={state.pcfPattern}
            digits={1}
            min={0}
            max={8}
            onChange={(pcfPattern) => setState((s) => ({ ...s, pcfPattern }))}
          />
          <div className="mode-pair">
            <HwButton
              on={state.pcfMode === "bp"}
              onClick={() => setState((s) => ({ ...s, pcfMode: "bp" }))}
            >
              BP
            </HwButton>
            <HwButton
              on={state.pcfMode === "lp"}
              onClick={() => setState((s) => ({ ...s, pcfMode: "lp" }))}
            >
              LP
            </HwButton>
            <span className="silk">MODE</span>
          </div>
        </div>
        <div className="pcf-sliders">
          {PCF_SLIDERS.map((label, i) => (
            <Fader
              key={label}
              label={label}
              value={state.pcf[i]}
              orientation="y"
              onChange={(value) =>
                setState((s) => {
                  const pcf = [...s.pcf] as RackState["pcf"]
                  pcf[i] = value
                  return { ...s, pcf }
                })
              }
            />
          ))}
        </div>
      </section>
      <section className="fx plate delay">
        <div className="fx-head">
          <Led bar on={state.delayOn} />
          <button
            type="button"
            className="silk title"
            onClick={() => setState((s) => ({ ...s, delayOn: !s.delayOn }))}
          >
            DELAY
          </button>
        </div>
        <div className="delay-top">
          <Stepper
            label="STEPS"
            value={state.delaySteps}
            digits={1}
            min={1}
            max={16}
            onChange={(delaySteps) => setState((s) => ({ ...s, delaySteps }))}
          />
          <HwButton
            on={state.delayMode}
            onClick={() => setState((s) => ({ ...s, delayMode: !s.delayMode }))}
          >
            MODE
          </HwButton>
        </div>
        <div className="mix-knobs">
          <Knob
            label="PAN"
            size="sm"
            value={state.delayPan}
            onChange={(delayPan) => setState((s) => ({ ...s, delayPan }))}
          />
          <Knob
            label="F.BACK"
            size="sm"
            value={state.delayFb}
            onChange={(delayFb) => setState((s) => ({ ...s, delayFb }))}
          />
        </div>
      </section>
      <section className="fx plate dist">
        <div className="fx-head">
          <Led bar on={state.distOn} />
          <button
            type="button"
            className="silk title"
            onClick={() => setState((s) => ({ ...s, distOn: !s.distOn }))}
          >
            DIST
          </button>
        </div>
        <div className="mix-knobs">
          <Knob
            label="AMOUNT"
            size="sm"
            value={state.distAmt}
            onChange={(distAmt) => setState((s) => ({ ...s, distAmt }))}
          />
          <Knob
            label="SHAPE"
            size="sm"
            value={state.distShape}
            onChange={(distShape) => setState((s) => ({ ...s, distShape }))}
          />
        </div>
      </section>
      <section className="fx plate comp">
        <div className="fx-head">
          <Led bar on={state.compOn} />
          <button
            type="button"
            className="silk title"
            onClick={() => setState((s) => ({ ...s, compOn: !s.compOn }))}
          >
            COMP
          </button>
        </div>
        <div className="mix-knobs">
          <Knob
            label="RATIO"
            size="sm"
            value={state.compRatio}
            onChange={(compRatio) => setState((s) => ({ ...s, compRatio }))}
          />
          <Knob
            label="THRES"
            size="sm"
            value={state.compThres}
            onChange={(compThres) => setState((s) => ({ ...s, compThres }))}
          />
        </div>
        <div className="gr-strip">
          {["10", "15", "0", "15", "16"].map((mark, i) => (
            <span key={`${mark}-${i}`}>
              <i data-on={state.compOn && i < 3 ? "true" : "false"} />
              {mark}
            </span>
          ))}
        </div>
      </section>
    </aside>
  )
}

function Sidebar({
  active,
  onAction,
}: {
  active: SidebarAction | null
  onAction: (action: SidebarAction) => void
}) {
  return (
    <nav className="sidebar plate">
      {SIDEBAR.map((action) => (
        <HwButton
          key={action}
          className="side-btn"
          on={active === action}
          onClick={() => onAction(action)}
        >
          {action}
        </HwButton>
      ))}
    </nav>
  )
}

