import { encodeMidi } from "@/lib/export/midi"
import { encodeMp3 } from "@/lib/export/mp3"
import { EXPORT_TRACKS, exportDroneControls, exportNotes, TRACK_NAMES, type ExportTrack } from "@/lib/export/notes"
import { renderMix } from "@/lib/export/render"
import { encodeWav } from "@/lib/export/wav"
import type { StudioState } from "@/lib/music/types"

export type ExportKind = "wav" | "mp3" | ExportTrack

export function isAudioExport(kind: ExportKind): kind is "wav" | "mp3" {
  return kind === "wav" || kind === "mp3"
}

export function isTrackExport(kind: string): kind is ExportTrack {
  return (EXPORT_TRACKS as readonly string[]).includes(kind)
}

function saveFile(bytes: Uint8Array, filename: string, mime: string): void {
  const copy = new Uint8Array(bytes.byteLength)
  copy.set(bytes)
  const url = URL.createObjectURL(new Blob([copy], { type: mime }))
  const link = document.createElement("a")
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

function channelsOf(buffer: AudioBuffer): [Float32Array, Float32Array] {
  const left = new Float32Array(buffer.length)
  const right = new Float32Array(buffer.length)
  left.set(buffer.getChannelData(0))
  right.set(buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : buffer.getChannelData(0))
  return [left, right]
}

export async function downloadExport(state: StudioState, kind: ExportKind): Promise<void> {
  if (kind === "wav" || kind === "mp3") {
    const buffer = await renderMix(state)
    const [left, right] = channelsOf(buffer)
    if (kind === "wav") {
      saveFile(encodeWav([left, right], buffer.sampleRate), "sorad-groove.wav", "audio/wav")
      return
    }
    saveFile(await encodeMp3(left, right, buffer.sampleRate), "sorad-groove.mp3", "audio/mpeg")
    return
  }
  const file = encodeMidi({
    name: TRACK_NAMES[kind],
    bpm: state.bpm,
    notes: exportNotes(state)[kind],
    controls: kind === "drone" ? exportDroneControls(state) : undefined,
  })
  saveFile(file, `sorad-${kind}.mid`, "audio/midi")
}
