# Metropolis Tycoon 3D

A 3D coastal city-building and management simulator built with React, TypeScript, Tailwind CSS, and Three.js.

## Play Live on GitHub Pages

Once GitHub Pages is enabled for this repository, play directly in your browser at:

**https://csrohithraj.github.io/-Metropolis-Tycoon-3D../**

### Enable GitHub Pages (one-time setup)

1. Push the full project to the `main` (or `master`) branch.
2. Open the repository on GitHub and go to **Settings → Pages**.
3. Under **Build and deployment → Source**, select **GitHub Actions** and save.
4. Open the **Actions** tab and run **Deploy to GitHub Pages** (or push a commit). Your game will be live within about a minute.

## Features

- **Procedural 3D City Engine**: 39 composite building structures and 6 road tiers with procedural PBR textures, dynamic lighting, rain and storm weather, coastal bay water, hills, clouds, and starfield.
- **40×40 Coastal Map**: Start in the central 20×20 sector and unlock 4 surrounding expansion quadrants (`North Ridge`, `Harborfront`, `West Valley`, `East Peninsula`).
- **Auto-Tiled Roads & Traffic**: Click-and-drag orthogonal L-shaped road construction with automatic intersections, crosswalks, road tier upgrades, and BFS road-graph vehicle routing.
- **Full Civic Simulation**: Power, water, waste, healthcare, education, public safety, transit, parks, land value, pollution, demographics, interconnected R/C/O/I demand, tax and budget sliders, municipal bonds, and neighborhood districts.
- **Game Modes & Local Saves**: Career (6 progression stages), Sandbox (optional unlimited treasury), and 3 Challenge Scenarios, backed by 3 local browser save slots with automatic migration for legacy V1 saves.
- **Procedural Web Audio**: Synthesized ambient wind/rain beds and construction, UI, and milestone sound effects with volume and mute controls.

## Controls

| Action | Control |
| --- | --- |
| Orbit camera | Left / Right mouse drag |
| Zoom | Mouse wheel |
| Pan camera | `WASD` or Arrow keys |
| Rotate placement | `R` |
| Toggle build dock | `H` |
| Toggle audio mute | `M` |
| Pause / Close modal | `Esc` or `P` |

## Local Development

```bash
npm install
npm run dev
```

Build for production:

```bash
npm run build
```

Build with a custom subpath (for example, GitHub Pages):

```bash
VITE_BASE_PATH=/metropolis-tycoon-3d/ npm run build
```

Run simulation tests and type checks:

```bash
npm test
npm run typecheck
```
