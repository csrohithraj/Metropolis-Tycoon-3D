import { GRID_SIZE, TILE_SIZE, WORLD_HALF, isDrivableRoad, isRoadType } from './catalog';
import { LAND_QUADRANTS } from './stages';
import { PlacedEntity } from './types';

export function tileKey(gx: number, gz: number): string {
  return `${gx},${gz}`;
}

export function isInsideGrid(gx: number, gz: number): boolean {
  return gx >= 0 && gx < GRID_SIZE && gz >= 0 && gz < GRID_SIZE;
}

export function gridToWorld(gx: number, gz: number): { x: number; z: number } {
  return {
    x: -WORLD_HALF + (gx + 0.5) * TILE_SIZE,
    z: -WORLD_HALF + (gz + 0.5) * TILE_SIZE,
  };
}

export function worldToGrid(x: number, z: number): { gx: number; gz: number } {
  return {
    gx: Math.floor((x + WORLD_HALF) / TILE_SIZE),
    gz: Math.floor((z + WORLD_HALF) / TILE_SIZE),
  };
}

export function isTileUnlocked(gx: number, gz: number, unlockedQuadrants: string[]): boolean {
  if (!isInsideGrid(gx, gz)) return false;
  // Core 20x20 always unlocked
  if (gx >= 10 && gx <= 29 && gz >= 10 && gz <= 29) return true;
  for (const q of LAND_QUADRANTS) {
    if (unlockedQuadrants.includes(q.id) && gx >= q.xMin && gx <= q.xMax && gz >= q.zMin && gz <= q.zMax) {
      return true;
    }
  }
  return false;
}

/**
 * Deterministic terrain elevation height function.
 * The central 40x40 buildable plateau is flat (y = 0) with gentle coastal slopes outside
 * and sculpted surrounding hills/mountains along the north/west/east horizon.
 */
export function terrainHeightAt(x: number, z: number): number {
  const halfBuild = WORLD_HALF + 2.5;
  const distX = Math.max(0, Math.abs(x) - halfBuild);
  const distZ = Math.max(0, Math.abs(z) - halfBuild);
  const edgeDist = Math.hypot(distX, distZ);

  // Inside buildable plateau: dead flat so buildings & roads sit flush with zero floating/clipping
  if (edgeDist <= 0.001) return 0;

  // South edge (+Z) slopes gracefully into coastal beach and ocean bay
  const southFactor = z > halfBuild ? Math.min(1, (z - halfBuild) / 22) : 0;
  if (z > halfBuild && Math.abs(x) < halfBuild + 40) {
    const slopeDown = -smoothstep(0, 18, z - halfBuild) * 4.2;
    const ripple = Math.sin(x * 0.08) * Math.cos(z * 0.06) * 0.35;
    return slopeDown + ripple * (1 - southFactor * 0.6);
  }

  // East & West coastal peninsulas curve down into bay around far edges
  const coastDrop = smoothstep(52, 95, Math.abs(x) + Math.max(0, z * 0.35)) * 4.5;

  // North (-Z) and flanks rise into scenic coastal mountain range
  const northBias = z < -halfBuild ? smoothstep(0, 48, -z - halfBuild) : 0;
  const flankBias = Math.max(0, Math.abs(x) - (halfBuild + 4)) / 36;
  const ridgeMask = Math.min(1, northBias * 1.1 + flankBias * 0.65);

  const n1 = Math.sin(x * 0.045 + 1.2) * Math.cos(z * 0.042 - 0.5);
  const n2 = Math.sin(x * 0.095 - z * 0.07) * 0.5;
  const n3 = Math.cos(x * 0.02 + z * 0.025) * 0.8;
  const hillHeight = Math.max(0, (n1 * 0.55 + n2 * 0.3 + n3 * 0.45 + 0.85)) * 18.0 * ridgeMask;

  // Blend smoothly from plateau edge
  const blend = smoothstep(0, 10, edgeDist);
  return blend * (hillHeight - coastDrop);
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(0.0001, edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export function buildEntityMap(entities: PlacedEntity[]): Map<string, PlacedEntity> {
  const map = new Map<string, PlacedEntity>();
  for (const e of entities) {
    map.set(tileKey(e.gx, e.gz), e);
  }
  return map;
}

export interface RoadMask {
  n: boolean; // gz - 1
  e: boolean; // gx + 1
  s: boolean; // gz + 1
  w: boolean; // gx - 1
  count: number;
}

export function getRoadMask(gx: number, gz: number, entityMap: Map<string, PlacedEntity>): RoadMask {
  const check = (x: number, z: number) => {
    const ent = entityMap.get(tileKey(x, z));
    return Boolean(ent && isRoadType(ent.type));
  };
  const n = check(gx, gz - 1);
  const e = check(gx + 1, gz);
  const s = check(gx, gz + 1);
  const w = check(gx - 1, gz);
  return { n, e, s, w, count: Number(n) + Number(e) + Number(s) + Number(w) };
}

export function hasAdjacentRoad(gx: number, gz: number, entityMap: Map<string, PlacedEntity>): boolean {
  const dirs = [
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0],
  ];
  for (const [dx, dz] of dirs) {
    const ent = entityMap.get(tileKey(gx + dx, gz + dz));
    if (ent && isRoadType(ent.type)) return true;
  }
  return false;
}

export function hasAdjacentDrivableRoad(gx: number, gz: number, entityMap: Map<string, PlacedEntity>): boolean {
  const dirs = [
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0],
  ];
  for (const [dx, dz] of dirs) {
    const ent = entityMap.get(tileKey(gx + dx, gz + dz));
    if (ent && isDrivableRoad(ent.type)) return true;
  }
  return false;
}

/**
 * Generates an L-shaped orthogonal road path between two grid tiles for click-and-drag construction.
 */
export function computeRoadDragLine(
  startGx: number,
  startGz: number,
  endGx: number,
  endGz: number
): Array<{ gx: number; gz: number }> {
  const result: Array<{ gx: number; gz: number }> = [];
  const dx = endGx - startGx;
  const dz = endGz - startGz;

  if (Math.abs(dx) >= Math.abs(dz)) {
    // Horizontal first, then vertical if needed
    const stepX = dx === 0 ? 1 : Math.sign(dx);
    for (let x = startGx; x !== endGx + stepX; x += stepX) {
      result.push({ gx: x, gz: startGz });
    }
    if (dz !== 0) {
      const stepZ = Math.sign(dz);
      for (let z = startGz + stepZ; z !== endGz + stepZ; z += stepZ) {
        result.push({ gx: endGx, gz: z });
      }
    }
  } else {
    // Vertical first, then horizontal if needed
    const stepZ = dz === 0 ? 1 : Math.sign(dz);
    for (let z = startGz; z !== endGz + stepZ; z += stepZ) {
      result.push({ gx: startGx, gz: z });
    }
    if (dx !== 0) {
      const stepX = Math.sign(dx);
      for (let x = startGx + stepX; x !== endGx + stepX; x += stepX) {
        result.push({ gx: x, gz: endGz });
      }
    }
  }

  return result;
}
