# cars-view3d

Interactive 3D automotive showroom & configurator built with React, TypeScript, Vite, and Three.js.

## Features
- **Dome Showroom**: Ribbed dark glass dome stage with color-synced energy coil turntable, backlit depth title behind the live 3D car, horizontal scrollable fleet selector with manufacturer crests, and Race Telemetry HUD with 4 radial gauges & live waveform exhaust audio.
- **360° Studio**: Orbit camera presets, dynamic paint-synced preset thumbnails and slider car thumbs, unlocked 360° interior cockpit view, and reservation modal.
- **Aero & X-Ray Lab**: Interactive wind tunnel streamlines, X-Ray chassis overlay, thermal mapping, and live telemetry gauges.
- **Versus**: Dual synced 3D head-to-head comparison with inward-facing vehicles, center-outward stat bars, 0°–360° sync slider, and Top View toggle.
- **Performance & Caching**: Persistent Browser Cache API (`carsview-models-v2`) + IndexedDB snapshot cache (`carsview-snapshots-v2`), compressed embedded textures, adaptive DPR/GPU profile, lightweight glass shaders, and on-demand rendering.

## Deployment (Vercel)
Includes `vercel.json` with strict security headers (`X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Cross-Origin-Resource-Policy`, `Permissions-Policy`), immutable asset caching, and SPA fallback routing. Source maps are disabled (`build.sourcemap: false`).

```bash
npm install
npm run dev
npm run build
```

> **Note**: Keep the GitHub repository **Private** to protect project source files. For production audio recordings, optional `.mp3` clips can be added under `public/audio/`.
