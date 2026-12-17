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
import { SCALE_LABELS } from "@/lib/music/harmony"
import { SCALE_IDS, WAVEFORMS, type ScaleId, type Waveform } from "@/lib/music/types"

const WAVE_LABELS: Record<Waveform, string> = {
  sine: "Sine",
  square: "Square",
  sawtooth: "Saw",
  triangle: "Triangle",
}

export function CommandMenu({
  open,
  onOpenChange,
  playing,
  arpEnabled,
  scale,
  waveform,
  onTogglePlay,
  onTechno,
  onTrance,
  onSave,
  onLoad,
  onScale,
  onWaveform,
  onRegenerate,
  onToggleArp,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  playing: boolean
  arpEnabled: boolean
  scale: ScaleId
  waveform: Waveform
  onTogglePlay: () => void
  onTechno: () => void
  onTrance: () => void
  onSave: () => void
  onLoad: () => void
  onScale: (scale: ScaleId) => void
  onWaveform: (waveform: Waveform) => void
  onRegenerate: () => void
  onToggleArp: () => void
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
      description="Play, load a pattern, or change the scale and waveform."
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
            <CommandItem onSelect={() => run(onToggleArp)}>
              {arpEnabled ? "Mute arp" : "Enable arp"}
            </CommandItem>
          </CommandGroup>
          <CommandSeparator />
          <CommandGroup heading="Patterns">
            <CommandItem onSelect={() => run(onTechno)}>Load techno groove</CommandItem>
            <CommandItem onSelect={() => run(onTrance)}>Load trance arp</CommandItem>
            <CommandItem onSelect={() => run(onSave)}>Save pattern</CommandItem>
            <CommandItem onSelect={() => run(onLoad)}>Load saved pattern</CommandItem>
            <CommandItem onSelect={() => run(onRegenerate)}>Rewrite arp</CommandItem>
          </CommandGroup>
          <CommandSeparator />
          <CommandGroup heading="Scale">
            {SCALE_IDS.map((id) => (
              <CommandItem key={id} onSelect={() => run(() => onScale(id))} data-checked={scale === id}>
                {SCALE_LABELS[id]}
              </CommandItem>
            ))}
          </CommandGroup>
          <CommandSeparator />
          <CommandGroup heading="Waveform">
            {WAVEFORMS.map((id) => (
              <CommandItem
                key={id}
                onSelect={() => run(() => onWaveform(id))}
                data-checked={waveform === id}
              >
                {WAVE_LABELS[id]}
              </CommandItem>
            ))}
          </CommandGroup>
        </CommandList>
      </Command>
    </CommandDialog>
  )
}
