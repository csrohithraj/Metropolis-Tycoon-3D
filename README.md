# Metropolis Tycoon 3D

A 3D coastal city-building and management simulator built with React, TypeScript, Tailwind CSS, and Three.js.

## Features

- **Procedural 3D Metropolis**: 39 distinct composite structures and 6 road tiers rendered with procedural PBR textures, dynamic day/night lighting, rain/storm weather, ocean bay, pine hills, clouds, and starfield.
- **40×40 Coastal World**: Start on the 20×20 plateau and unlock 4 surrounding coastal and mountain sectors.
- **Real Simulation**: Auto-tiled multi-tier roads with click-and-drag L-path placement, BFS road-graph traffic AI, utilities (power, water, waste), civic services, land value, pollution, demographics, R/C/O/I demand, tax/budget sliders, municipal bonds, and neighborhood districts.
- **Modes & Saves**: Career (6 stages), Sandbox, and 3 Challenge Scenarios, plus 3-slot local browser saves with automatic migration for legacy V1 saves.
- **Procedural Audio**: Web Audio synthesizer for wind, rain, construction, and milestone cues.

## Run Locally

```bash
npm install
npm run dev
```

Run simulation tests:

```bash
npm test
```

## Hosting on GitHub Pages

This repo includes `.github/workflows/deploy-pages.yml` to host the playable game directly on GitHub Pages:

1. Push/sync this full project to your GitHub repository.
2. Open your repository on GitHub → **Settings** → **Pages**.
3. Under **Build and deployment → Source**, select **GitHub Actions**.
4. Wait for the **Deploy to GitHub Pages** workflow to finish (or run it manually from the **Actions** tab). Your game will be live at `https://<username>.github.io/<repo-name>/`.

> **Note on static hosting:** The full 3D city-building game and local browser saves work 100% on GitHub Pages. The optional **Live Voice Translator** drawer uses the Node.js WebSocket server (`server.ts`) and `GEMINI_API_KEY`, so it only works when hosted on a Node.js runtime (such as AI Studio / Cloud Run).
