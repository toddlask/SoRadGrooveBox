# SoRad Groovebox

A browser groovebox for Sonic Radiation. Dark and Silver switch the rack between black brushed metal and stainless steel. The choice stays in this browser. Active steps glow white in both finishes. Two monophonic resonant bass lines, a deep drum kit, and a tight drum kit share one tempo. A mixer sets level, pan, and a delay send for each machine. Drive, a pattern filter, and a master compressor sit on the mix. Pattern mode loops the selected pattern of each machine. Song mode arranges those patterns across bars.

Every sound is synthesized with the Web Audio API. Nothing is downloaded as a sample. Bass A, Bass B, and the stack are 16-step sequences: each step sets a note, an accent, and a slide. Random writes a new pattern for the machine you are editing, or new band levels for the drone. Undo and redo put pattern edits and preset loads back. Named presets keep the whole groove in this browser: every track, the tempo, and the mixer. Export presets writes that library to a JSON file, and Import presets reads it back.

Audio starts only after Play, a piano key, or a computer key. Grooves are saved in this browser (`localStorage` key `sorad-groovebox.v2`). An older `sorad-groovebox.v1` pattern loads into the warm kit and Bass A. Techno, Trance, Body, March, and Wire each restore every track: both bass lines, both drum kits, the stack, and the drone. Body, March, and Wire are original electronic-body grooves: a driven bass, hard drums, and short stabs. Stack is an eight-voice synthesizer with its own step sequence. Growl is a synced saw through a sweeping resonant filter, with its own note, accent, and slide sequence. Guitar is a bright driven tone with a flanger, a phaser, a delay, and a pitch dive, sequenced the same way. Drone is a layered ambient bed; its MIDI file is controller data because the drone has no notes.

## Scripts

```bash
npm install
npm run dev
npm test
npm run lint
npm run typecheck
npm run build
npm start
```

The app is a static Next.js page and can be deployed on Vercel without a custom server.

## Keys

- `A`–`K` play the bass you are editing (Bass A from Mix). `Z` and `X` move the octave. Space starts and stops. Ctrl or Cmd `Z` undoes a pattern or preset edit. Shift `Z` or Ctrl `Y` redoes it.
- Ctrl or Cmd `K` opens the command palette.
- Shuffle delays the offbeats of patterns that have Shuffle on. Bass patterns default to straight time.
- Mix exports the current pattern, or the song loop, as WAV and MP3. Each machine also exports its own MIDI file.

## Third-party notices

These components are used inside this application. They are not redistributed as a component kit.

- shadcn/ui components in `src/components/ui`: MIT
- Base UI (`@base-ui/react`): MIT
- cmdk: MIT
- Sonner: MIT
- next-themes: MIT
- Motion: MIT
- Lucide: ISC
- Magic UI Dot Pattern (`src/components/ui/dot-pattern.tsx`): MIT. The static background uses one SVG pattern.
- Aceternity UI Spotlight (`src/components/ui/spotlight.tsx`): free to use in an application, including commercially. It is not included here as a library for others to reuse. https://ui.aceternity.com/licence
- Animate UI slider primitive: MIT plus Commons Clause, © 2025 Elliot Sutton. You may use it in an application, including commercially. You may not sell or redistribute the component itself, alone or in a bundle.
- React Bits Shiny Text (`src/components/ShinyText.tsx`): MIT plus Commons Clause, © David Haz. You may use it in an application, including commercially. You may not sell, sublicense, or redistribute the component on its own, in a bundle, or as a port.
- LAME MP3 encoder via `@breezystack/lamejs`: LGPL. The package is used unmodified to encode the mix. https://lame.sourceforge.net/
