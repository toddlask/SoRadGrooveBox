# SoRad Groovebox

Interactive 4-rack hardware UI for Sonic Radiation. This build is a front-end preview: every control is live in the browser, and the audio engine is not wired yet.

Dark and Silver switch the rack between charcoal brushed metal and darker satin aluminum. The DARK and SILVER buttons sit in the top-right title plate. Active pads, LEDs, and 7-segment readouts glow white in both finishes.

## Scripts

```bash
npm install
npm run dev
npm run lint
npm run typecheck
npm run build
npm start
```

The app is a Next.js page and deploys on Vercel without a custom server.

## Rack

- Top transport: swing, tempo, pattern/song mode, play controls, bar, loop, start, and length.
- Four rows: a pattern bank, one instrument, and a mix strip.
- Instruments: two acid bass synths, an 808-style drum machine, and a 909-style drum machine.
- Right column: master, PCF, delay, distortion, and compressor.
- Far-right sidebar: song, bank, save, export, sync, and reset actions. These currently confirm UI-only preview mode. Reset restores the default rack.
