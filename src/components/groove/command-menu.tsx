"use client"

import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from "@/components/ui/command"
import { PRESET_IDS, PRESETS, type PresetId } from "@/lib/music/studio"
import { type BassWave, type PlayMode } from "@/lib/music/types"

export function CommandMenu({
  open,
  onOpenChange,
  playing,
  mode,
  wave,
  onTogglePlay,
  onMode,
  onPreset,
  onSave,
  onLoad,
  onWave,
  onClear,
  onCopy,
  onPaste,
  onUndo,
  onRedo,
  onExport,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  playing: boolean
  mode: PlayMode
  wave: BassWave
  onTogglePlay: () => void
  onMode: (mode: PlayMode) => void
  onPreset: (id: PresetId) => void
  onSave: () => void
  onLoad: () => void
  onWave: (wave: BassWave) => void
  onClear: () => void
  onCopy: () => void
  onPaste: () => void
  onUndo: () => void
  onRedo: () => void
  onExport: (kind: "wav" | "mp3" | "bassA" | "bassB" | "warm" | "punch" | "stack" | "drone" | "growl" | "guitar") => void
}) {
  function run(action: () => void) {
    action()
    onOpenChange(false)
  }

  return (
    <CommandDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Command palette"
      description="Play, arrange, or edit the current pattern."
      className="sm:max-w-lg"
    >
      <Command>
        <CommandInput placeholder="Search commands" aria-label="Search commands" />
        <CommandList>
          <CommandEmpty>No matching command.</CommandEmpty>
          <CommandGroup heading="Transport">
            <CommandItem onSelect={() => run(onTogglePlay)}>
              {playing ? "Stop" : "Play"}
              <CommandShortcut>Space</CommandShortcut>
            </CommandItem>
            <CommandItem onSelect={() => run(() => onMode("pattern"))} data-checked={mode === "pattern"}>
              Pattern mode
            </CommandItem>
            <CommandItem onSelect={() => run(() => onMode("song"))} data-checked={mode === "song"}>
              Song mode
            </CommandItem>
          </CommandGroup>
          <CommandSeparator />
          <CommandGroup heading="Patterns">
            {PRESET_IDS.map((id) => (
              <CommandItem key={id} onSelect={() => run(() => onPreset(id))}>
                Load {PRESETS[id].label.toLowerCase()} groove
              </CommandItem>
            ))}
            <CommandItem onSelect={() => run(onSave)}>Save on this device</CommandItem>
            <CommandItem onSelect={() => run(onLoad)}>Load saved groove</CommandItem>
            <CommandItem onSelect={() => run(onCopy)}>Copy pattern</CommandItem>
            <CommandItem onSelect={() => run(onPaste)}>Paste pattern</CommandItem>
            <CommandItem onSelect={() => run(onClear)}>Clear pattern</CommandItem>
            <CommandItem onSelect={() => run(onUndo)}>Undo</CommandItem>
            <CommandItem onSelect={() => run(onRedo)}>Redo</CommandItem>
          </CommandGroup>
          <CommandSeparator />
          <CommandGroup heading="Export">
            <CommandItem onSelect={() => run(() => onExport("wav"))}>Export mix as WAV</CommandItem>
            <CommandItem onSelect={() => run(() => onExport("mp3"))}>Export mix as MP3</CommandItem>
            <CommandItem onSelect={() => run(() => onExport("bassA"))}>Export Bass A MIDI</CommandItem>
            <CommandItem onSelect={() => run(() => onExport("bassB"))}>Export Bass B MIDI</CommandItem>
            <CommandItem onSelect={() => run(() => onExport("warm"))}>Export warm kit MIDI</CommandItem>
            <CommandItem onSelect={() => run(() => onExport("punch"))}>Export punch kit MIDI</CommandItem>
            <CommandItem onSelect={() => run(() => onExport("stack"))}>Export stack MIDI</CommandItem>
            <CommandItem onSelect={() => run(() => onExport("drone"))}>Export drone MIDI</CommandItem>
            <CommandItem onSelect={() => run(() => onExport("growl"))}>Export growl MIDI</CommandItem>
            <CommandItem onSelect={() => run(() => onExport("guitar"))}>Export guitar MIDI</CommandItem>
          </CommandGroup>
          <CommandSeparator />
          <CommandGroup heading="Bass wave">
            <CommandItem onSelect={() => run(() => onWave("sawtooth"))} data-checked={wave === "sawtooth"}>
              Saw
            </CommandItem>
            <CommandItem onSelect={() => run(() => onWave("square"))} data-checked={wave === "square"}>
              Square
            </CommandItem>
          </CommandGroup>
        </CommandList>
      </Command>
    </CommandDialog>
  )
}
