import * as THREE from 'three';

export interface ProceduralTexturePack {
  glassOfficeMap: THREE.CanvasTexture;
  glassOfficeEmissive: THREE.CanvasTexture;
  apartmentMap: THREE.CanvasTexture;
  apartmentEmissive: THREE.CanvasTexture;
  brickMap: THREE.CanvasTexture;
  brickEmissive: THREE.CanvasTexture;
  retailMap: THREE.CanvasTexture;
  retailEmissive: THREE.CanvasTexture;
  industrialMap: THREE.CanvasTexture;
  grassMap: THREE.CanvasTexture;
  grassBump: THREE.CanvasTexture;
  asphaltMap: THREE.CanvasTexture;
  plazaMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  roadTileCache: Map<string, THREE.CanvasTexture>;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function seeded(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  isColor: boolean,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function buildFacadePair(
  anisotropy: number,
  opts: {
    base: string;
    mullion: string;
    windowDay: string[];
    windowNight: string[];
    cols: number;
    rows: number;
    padX: number;
    padY: number;
    litProb: number;
    seed: number;
    accentStripe?: string;
  }
): { map: THREE.CanvasTexture; emissive: THREE.CanvasTexture } {
  const W = 256;
  const H = 256;
  const [dc, dctx] = makeCanvas(W, H);
  const [ec, ectx] = makeCanvas(W, H);
  const rand = seeded(opts.seed);

  dctx.fillStyle = opts.base;
  dctx.fillRect(0, 0, W, H);
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, W, H);

  // Subtle architectural panel noise
  for (let i = 0; i < 420; i++) {
    const x = rand() * W;
    const y = rand() * H;
    const alpha = 0.02 + rand() * 0.04;
    dctx.fillStyle = rand() > 0.5 ? `rgba(255,255,255,${alpha})` : `rgba(0,0,0,${alpha})`;
    dctx.fillRect(x, y, 6 + rand() * 14, 2 + rand() * 5);
  }

  const cw = W / opts.cols;
  const ch = H / opts.rows;

  for (let r = 0; r < opts.rows; r++) {
    if (opts.accentStripe) {
      dctx.fillStyle = opts.accentStripe;
      dctx.fillRect(0, r * ch, W, 3);
    }
    for (let c = 0; c < opts.cols; c++) {
      const wx = c * cw + opts.padX;
      const wy = r * ch + opts.padY;
      const ww = cw - opts.padX * 2;
      const wh = ch - opts.padY * 2;

      const dayCol = opts.windowDay[Math.floor(rand() * opts.windowDay.length)];
      dctx.fillStyle = dayCol;
      dctx.fillRect(wx, wy, ww, wh);

      // Subtle sky reflection gradient inside glass pane
      const grad = dctx.createLinearGradient(wx, wy, wx, wy + wh);
      grad.addColorStop(0, 'rgba(255,255,255,0.22)');
      grad.addColorStop(0.55, 'rgba(255,255,255,0.03)');
      grad.addColorStop(1, 'rgba(10,20,35,0.22)');
      dctx.fillStyle = grad;
      dctx.fillRect(wx, wy, ww, wh);

      // Mullion outline
      dctx.strokeStyle = opts.mullion;
      dctx.lineWidth = 1.5;
      dctx.strokeRect(wx, wy, ww, wh);

      // Night emissive window glow
      if (rand() < opts.litProb) {
        const nightCol = opts.windowNight[Math.floor(rand() * opts.windowNight.length)];
        ectx.fillStyle = nightCol;
        ectx.fillRect(wx + 1, wy + 1, Math.max(1, ww - 2), Math.max(1, wh - 2));
      }
    }
  }

  return {
    map: finalizeTexture(dc, anisotropy, true),
    emissive: finalizeTexture(ec, anisotropy, true),
  };
}

function buildIndustrialMap(anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#adb4bc';
  ctx.fillRect(0, 0, 256, 256);

  // Corrugated vertical ribs
  for (let x = 0; x < 256; x += 8) {
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(x, 0, 3, 256);
    ctx.fillStyle = 'rgba(20,28,38,0.09)';
    ctx.fillRect(x + 4, 0, 3, 256);
  }
  // Horizontal seam & warning stripe near base
  ctx.fillStyle = '#5c6670';
  ctx.fillRect(0, 122, 256, 6);
  ctx.fillStyle = '#d4943a';
  ctx.fillRect(0, 234, 256, 12);
  // Clerestory windows
  for (let x = 18; x < 240; x += 48) {
    ctx.fillStyle = '#384c5e';
    ctx.fillRect(x, 42, 32, 22);
    ctx.fillStyle = 'rgba(220,240,255,0.22)';
    ctx.fillRect(x + 2, 44, 28, 8);
  }
  return finalizeTexture(c, anisotropy, true);
}

function buildGrassPair(anisotropy: number): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const [dc, dctx] = makeCanvas(256, 256);
  const [bc, bctx] = makeCanvas(256, 256);
  const rand = seeded(404);

  dctx.fillStyle = '#5f8a52';
  dctx.fillRect(0, 0, 256, 256);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 4800; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const sz = 1 + rand() * 4;
    const tone = rand();
    if (tone < 0.35) dctx.fillStyle = 'rgba(72,114,58,0.34)';
    else if (tone < 0.7) dctx.fillStyle = 'rgba(116,158,86,0.26)';
    else dctx.fillStyle = 'rgba(134,152,96,0.20)';
    dctx.fillRect(x, y, sz, sz);

    const bv = Math.floor(96 + rand() * 68);
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bctx.fillRect(x, y, sz, sz);
  }

  return {
    map: finalizeTexture(dc, anisotropy, true, 16, 16),
    bump: finalizeTexture(bc, anisotropy, false, 16, 16),
  };
}

function buildAsphaltMap(anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  const rand = seeded(99);
  ctx.fillStyle = '#333b45';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 6500; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const v = 38 + Math.floor(rand() * 34);
    ctx.fillStyle = `rgba(${v},${v + 3},${v + 8},0.35)`;
    ctx.fillRect(x, y, 2, 2);
  }
  return finalizeTexture(c, anisotropy, true, 2, 2);
}

function buildPlazaMap(anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#c2c7cc';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(70,82,96,0.26)';
  ctx.lineWidth = 2;
  for (let x = 0; x <= 256; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();
  }
  for (let y = 0; y <= 256; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  const rand = seeded(71);
  for (let r = 0; r < 8; r++) {
    for (let col = 0; col < 8; col++) {
      if (rand() > 0.55) {
        ctx.fillStyle = `rgba(255,255,255,${0.05 + rand() * 0.08})`;
        ctx.fillRect(col * 32 + 2, r * 32 + 2, 28, 28);
      } else {
        ctx.fillStyle = `rgba(40,52,66,${0.03 + rand() * 0.06})`;
        ctx.fillRect(col * 32 + 2, r * 32 + 2, 28, 28);
      }
    }
  }
  return finalizeTexture(c, anisotropy, true, 1, 1);
}

function buildContactShadowMap(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
  g.addColorStop(0, 'rgba(6,12,20,0.52)');
  g.addColorStop(0.55, 'rgba(6,12,20,0.22)');
  g.addColorStop(1, 'rgba(6,12,20,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates crisp auto-tiled road surface textures with sidewalks, kerbs, asphalt,
 * dashed lane dividers, double-yellow medians, and zebra crosswalks at junctions!
 */
export function getOrCreateRoadTexture(
  pack: ProceduralTexturePack,
  tier: number,
  mask: { n: boolean; e: boolean; s: boolean; w: boolean },
  anisotropy: number
): THREE.CanvasTexture {
  const key = `${tier}_${Number(mask.n)}${Number(mask.e)}${Number(mask.s)}${Number(mask.w)}`;
  const cached = pack.roadTileCache.get(key);
  if (cached) return cached;

  const S = 256;
  const [c, ctx] = makeCanvas(S, S);
  const rand = seeded(tier * 131 + Number(mask.n) * 7 + Number(mask.e) * 19);

  if (tier === 0) {
    // Pedestrian stone promenade
    ctx.fillStyle = '#c8c4bc';
    ctx.fillRect(0, 0, S, S);
    ctx.strokeStyle = 'rgba(85,80,72,0.25)';
    ctx.lineWidth = 2;
    for (let i = 0; i <= S; i += 32) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, S);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(S, i);
      ctx.stroke();
    }
    // Decorative green edge planters
    ctx.fillStyle = '#4e8a55';
    ctx.fillRect(0, 0, 22, S);
    ctx.fillRect(S - 22, 0, 22, S);
    ctx.fillStyle = '#e5ded2';
    ctx.fillRect(22, 0, 6, S);
    ctx.fillRect(S - 28, 0, 6, S);
    const tex = finalizeTexture(c, anisotropy, true);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    pack.roadTileCache.set(key, tex);
    return tex;
  }

  // Sidewalk base
  ctx.fillStyle = tier === 5 ? '#59636e' : '#aeb5be';
  ctx.fillRect(0, 0, S, S);

  // Subtle sidewalk paver lines
  ctx.strokeStyle = 'rgba(52,60,70,0.18)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i <= S; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, S);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(S, i);
    ctx.stroke();
  }

  const asphaltColor = tier === 5 ? '#262d36' : tier >= 3 ? '#2c343e' : '#353e49';
  const roadW = tier === 1 ? 132 : tier === 2 ? 156 : tier === 3 ? 186 : tier === 4 ? 196 : 210;
  const pad = (S - roadW) / 2;
  const count = Number(mask.n) + Number(mask.e) + Number(mask.s) + Number(mask.w);

  const drawAsphaltRect = (x: number, y: number, w: number, h: number) => {
    ctx.fillStyle = asphaltColor;
    ctx.fillRect(x, y, w, h);
    // Asphalt grain
    for (let i = 0; i < 420; i++) {
      const gx = x + rand() * w;
      const gy = y + rand() * h;
      const v = 35 + Math.floor(rand() * 32);
      ctx.fillStyle = `rgba(${v},${v + 2},${v + 5},0.28)`;
      ctx.fillRect(gx, gy, 2, 2);
    }
  };

  // Curbs around center box
  ctx.fillStyle = tier === 5 ? '#757e88' : '#d2d7de';
  ctx.fillRect(pad - 6, pad - 6, roadW + 12, roadW + 12);
  if (mask.n || count === 0) ctx.fillRect(pad - 6, 0, roadW + 12, pad);
  if (mask.s || count === 0) ctx.fillRect(pad - 6, S - pad, roadW + 12, pad);
  if (mask.w) ctx.fillRect(0, pad - 6, pad, roadW + 12);
  if (mask.e) ctx.fillRect(S - pad, pad - 6, pad, roadW + 12);

  // Asphalt arms
  drawAsphaltRect(pad, pad, roadW, roadW);
  if (mask.n || count === 0) drawAsphaltRect(pad, 0, roadW, pad + 2);
  if (mask.s || count === 0) drawAsphaltRect(pad, S - pad - 2, roadW, pad + 2);
  if (mask.w) drawAsphaltRect(0, pad, pad + 2, roadW);
  if (mask.e) drawAsphaltRect(S - pad - 2, pad, pad + 2, roadW);

  // Lane markings & center stripes
  const drawStripesVert = (y0: number, y1: number) => {
    const mid = S / 2;
    if (tier >= 3) {
      // Double yellow center or boulevard median
      ctx.fillStyle = tier === 4 ? '#4d8b58' : '#e6b843';
      const mw = tier === 4 ? 14 : 4;
      if (tier === 4) {
        ctx.fillRect(mid - mw / 2, y0, mw, y1 - y0);
      } else {
        ctx.fillRect(mid - 5, y0, 3, y1 - y0);
        ctx.fillRect(mid + 2, y0, 3, y1 - y0);
      }
      // Dashed white lane dividers
      ctx.fillStyle = 'rgba(240,244,248,0.82)';
      for (let y = y0 + 6; y < y1 - 6; y += 26) {
        ctx.fillRect(mid - roadW * 0.26, y, 3, 14);
        ctx.fillRect(mid + roadW * 0.26 - 3, y, 3, 14);
      }
    } else if (tier === 2) {
      ctx.fillStyle = '#e6b843';
      for (let y = y0 + 8; y < y1 - 6; y += 28) {
        ctx.fillRect(mid - 2, y, 4, 15);
      }
    } else {
      ctx.fillStyle = 'rgba(240,244,248,0.55)';
      for (let y = y0 + 10; y < y1 - 6; y += 30) {
        ctx.fillRect(mid - 1.5, y, 3, 12);
      }
    }
    // Outer highway shoulder lines
    if (tier === 5) {
      ctx.fillStyle = 'rgba(245,248,252,0.86)';
      ctx.fillRect(pad + 6, y0, 4, y1 - y0);
      ctx.fillRect(S - pad - 10, y0, 4, y1 - y0);
    }
  };

  const drawStripesHoriz = (x0: number, x1: number) => {
    const mid = S / 2;
    if (tier >= 3) {
      ctx.fillStyle = tier === 4 ? '#4d8b58' : '#e6b843';
      if (tier === 4) {
        ctx.fillRect(x0, mid - 7, x1 - x0, 14);
      } else {
        ctx.fillRect(x0, mid - 5, x1 - x0, 3);
        ctx.fillRect(x0, mid + 2, x1 - x0, 3);
      }
      ctx.fillStyle = 'rgba(240,244,248,0.82)';
      for (let x = x0 + 6; x < x1 - 6; x += 26) {
        ctx.fillRect(x, mid - roadW * 0.26, 14, 3);
        ctx.fillRect(x, mid + roadW * 0.26 - 3, 14, 3);
      }
    } else if (tier === 2) {
      ctx.fillStyle = '#e6b843';
      for (let x = x0 + 8; x < x1 - 6; x += 28) {
        ctx.fillRect(x, mid - 2, 15, 4);
      }
    } else {
      ctx.fillStyle = 'rgba(240,244,248,0.55)';
      for (let x = x0 + 10; x < x1 - 6; x += 30) {
        ctx.fillRect(x, mid - 1.5, 12, 3);
      }
    }
    if (tier === 5) {
      ctx.fillStyle = 'rgba(245,248,252,0.86)';
      ctx.fillRect(x0, pad + 6, x1 - x0, 4);
      ctx.fillRect(x0, S - pad - 10, x1 - x0, 4);
    }
  };

  const isStraightVert = (mask.n || mask.s || count === 0) && !mask.e && !mask.w;
  const isStraightHoriz = (mask.e || mask.w) && !mask.n && !mask.s;

  if (isStraightVert) {
    drawStripesVert(0, S);
  } else if (isStraightHoriz) {
    drawStripesHoriz(0, S);
  } else {
    // Draw arm markings outside junction box
    if (mask.n) drawStripesVert(0, pad - 4);
    if (mask.s) drawStripesVert(S - pad + 4, S);
    if (mask.w) drawStripesHoriz(0, pad - 4);
    if (mask.e) drawStripesHoriz(S - pad + 4, S);

    // Zebra crosswalks at 3-way and 4-way intersections (non-highway)
    if (count >= 3 && tier < 5) {
      ctx.fillStyle = 'rgba(242,246,250,0.86)';
      const stripeCount = Math.max(5, Math.floor(roadW / 24));
      const step = (roadW - 18) / stripeCount;
      for (let i = 0; i < stripeCount; i++) {
        const off = pad + 11 + i * step;
        if (mask.n) ctx.fillRect(off, pad - 14, 10, 14);
        if (mask.s) ctx.fillRect(off, S - pad, 10, 14);
        if (mask.w) ctx.fillRect(pad - 14, off, 14, 10);
        if (mask.e) ctx.fillRect(S - pad, off, 14, 10);
      }
    }
  }

  const tex = finalizeTexture(c, anisotropy, true);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  pack.roadTileCache.set(key, tex);
  return tex;
}

export function createProceduralTexturePack(anisotropy: number): ProceduralTexturePack {
  const office = buildFacadePair(anisotropy, {
    base: '#3a4e66',
    mullion: '#1d2a3a',
    windowDay: ['#5c82aa', '#6e98c2', '#4c6f94', '#7ca7cf'],
    windowNight: ['#ffd994', '#ffe9be', '#b8e0ff', '#fff0d1'],
    cols: 8,
    rows: 10,
    padX: 3,
    padY: 4,
    litProb: 0.44,
    seed: 11,
  });

  const apt = buildFacadePair(anisotropy, {
    base: '#cfd4d8',
    mullion: '#5a646e',
    windowDay: ['#4d6780', '#5b7894', '#40566b'],
    windowNight: ['#ffca7a', '#ffdca1', '#ffe8be'],
    cols: 6,
    rows: 8,
    padX: 6,
    padY: 6,
    litProb: 0.48,
    seed: 23,
    accentStripe: '#b4bcc4',
  });

  const brick = buildFacadePair(anisotropy, {
    base: '#9c5a44',
    mullion: '#4c3228',
    windowDay: ['#3d5366', '#4a6277', '#344757'],
    windowNight: ['#ffcf82', '#ffe0a8'],
    cols: 5,
    rows: 6,
    padX: 8,
    padY: 7,
    litProb: 0.5,
    seed: 37,
  });

  const retail = buildFacadePair(anisotropy, {
    base: '#dde2e8',
    mullion: '#495462',
    windowDay: ['#628ab0', '#7ca4ca', '#4e7194'],
    windowNight: ['#ffe3a6', '#d1eeff', '#fff1cc'],
    cols: 4,
    rows: 4,
    padX: 6,
    padY: 10,
    litProb: 0.72,
    seed: 53,
  });

  const grass = buildGrassPair(anisotropy);
  const industrialMap = buildIndustrialMap(anisotropy);
  const asphaltMap = buildAsphaltMap(anisotropy);
  const plazaMap = buildPlazaMap(anisotropy);
  const contactShadowMap = buildContactShadowMap();
  const roadTileCache = new Map<string, THREE.CanvasTexture>();

  return {
    glassOfficeMap: office.map,
    glassOfficeEmissive: office.emissive,
    apartmentMap: apt.map,
    apartmentEmissive: apt.emissive,
    brickMap: brick.map,
    brickEmissive: brick.emissive,
    retailMap: retail.map,
    retailEmissive: retail.emissive,
    industrialMap,
    grassMap: grass.map,
    grassBump: grass.bump,
    asphaltMap,
    plazaMap,
    contactShadowMap,
    roadTileCache,
    dispose: () => {
      [
        office.map,
        office.emissive,
        apt.map,
        apt.emissive,
        brick.map,
        brick.emissive,
        retail.map,
        retail.emissive,
        industrialMap,
        grass.map,
        grass.bump,
        asphaltMap,
        plazaMap,
        contactShadowMap,
        ...roadTileCache.values(),
      ].forEach((t) => t.dispose());
      roadTileCache.clear();
    },
  };
}
