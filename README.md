# SoRad Groovebox

A browser groovebox for Sonic Radiation: a 16-step drum machine, one synthesizer, and an arpeggiator on a shared tempo, transport, and clock. Drums and the synth are generated with the Web Audio API. Nothing is downloaded as a sample.

Audio starts only after Play, a piano key, or a computer key. Patterns can be saved in this browser (`localStorage` key `sorad-groovebox.v1`). Techno and Trance load starter patterns.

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

- `A`–`K` play one octave. `Z` and `X` move the octave. Space starts and stops.
- Ctrl or Cmd `K` opens the command palette.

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
