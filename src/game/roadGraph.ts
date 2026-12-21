import { BUILDING_CATALOG, isDrivableRoad } from './catalog';
import { tileKey } from './grid';
import { PlacedEntity } from './types';

export interface RoadNode {
  key: string;
  gx: number;
  gz: number;
  capacity: number;
  speed: number;
  tier: number;
  neighbors: string[];
}

export interface RoadGraph {
  nodes: Map<string, RoadNode>;
  keys: string[];
}

const DIRS: ReadonlyArray<[number, number]> = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];

export function buildRoadGraph(entities: PlacedEntity[]): RoadGraph {
  const nodes = new Map<string, RoadNode>();
  const keys: string[] = [];

  for (const ent of entities) {
    if (!isDrivableRoad(ent.type)) continue;
    const def = BUILDING_CATALOG[ent.type];
    const key = tileKey(ent.gx, ent.gz);
    nodes.set(key, {
      key,
      gx: ent.gx,
      gz: ent.gz,
      capacity: def.roadCapacity ?? 18,
      speed: def.roadSpeed ?? 1.0,
      tier: def.roadTier ?? 2,
      neighbors: [],
    });
    keys.push(key);
  }

  for (const node of nodes.values()) {
    for (const [dx, dz] of DIRS) {
      const nKey = tileKey(node.gx + dx, node.gz + dz);
      if (nodes.has(nKey)) {
        node.neighbors.push(nKey);
      }
    }
  }

  return { nodes, keys };
}

/**
 * Shortest-path route finder across connected drivable road tiles (BFS weighted by speed preference).
 */
export function findRoadPath(graph: RoadGraph, startKey: string, endKey: string, maxVisited = 280): string[] {
  if (startKey === endKey) return [startKey];
  if (!graph.nodes.has(startKey) || !graph.nodes.has(endKey)) return [];

  const prev = new Map<string, string | null>();
  const queue: string[] = [startKey];
  prev.set(startKey, null);
  let head = 0;

  while (head < queue.length && head < maxVisited) {
    const currKey = queue[head++];
    if (currKey === endKey) {
      const path: string[] = [];
      let trace: string | null = endKey;
      while (trace !== null) {
        path.push(trace);
        trace = prev.get(trace) ?? null;
      }
      path.reverse();
      return path;
    }

    const curr = graph.nodes.get(currKey);
    if (!curr) continue;
    for (const nKey of curr.neighbors) {
      if (!prev.has(nKey)) {
        prev.set(nKey, currKey);
        queue.push(nKey);
      }
    }
  }

  return [];
}

/**
 * Computes traffic load (0..1.5) per road tile based on nearby active buildings,
 * road capacity, transit reduction, and weather slowdown.
 */
export function computeTrafficLoads(
  graph: RoadGraph,
  entities: PlacedEntity[],
  transitCoverageByTile: Map<string, number>,
  weatherRainPenalty: number
): { loadMap: Map<string, number>; trafficFlow: number; congestedCount: number } {
  const loadMap = new Map<string, number>();
  if (graph.keys.length === 0) {
    return { loadMap, trafficFlow: 100, congestedCount: 0 };
  }

  const rawFlow = new Map<string, number>();
  for (const key of graph.keys) rawFlow.set(key, 0);

  // Every active building emits commuter/freight demand distributed along adjacent road tiles
  for (const ent of entities) {
    const def = BUILDING_CATALOG[ent.type];
    if (def.category === 'roads' || def.category === 'leisure') continue;
    const levelMult = 1 + (ent.level - 1) * 0.45;
    let emission = 0;
    if (def.category === 'residential') emission = def.housing * 0.08 * levelMult;
    else if (def.category === 'commercial') emission = def.jobs * 0.14 * levelMult;
    else if (def.category === 'industrial') emission = def.jobs * 0.16 * levelMult;
    else emission = def.jobs * 0.08;

    if (emission <= 0) continue;

    // Distribute emission to roads within Manhattan radius 2
    const nearbyRoads: RoadNode[] = [];
    for (let dx = -2; dx <= 2; dx++) {
      for (let dz = -2; dz <= 2; dz++) {
        if (Math.abs(dx) + Math.abs(dz) > 2) continue;
        const rNode = graph.nodes.get(tileKey(ent.gx + dx, ent.gz + dz));
        if (rNode) nearbyRoads.push(rNode);
      }
    }
    if (nearbyRoads.length === 0) continue;

    const perRoad = emission / Math.max(1, nearbyRoads.length * 0.6);
    for (const rNode of nearbyRoads) {
      const transitRelief = 1 - Math.min(0.45, (transitCoverageByTile.get(rNode.key) ?? 0) * 0.45);
      const prevLoad = rawFlow.get(rNode.key) ?? 0;
      rawFlow.set(rNode.key, prevLoad + perRoad * transitRelief * weatherRainPenalty);
    }
  }

  let totalLoad = 0;
  let congestedCount = 0;
  for (const key of graph.keys) {
    const node = graph.nodes.get(key)!;
    // Intersections experience slightly higher queue pressure
    const junctionFactor = node.neighbors.length >= 4 ? 1.18 : node.neighbors.length === 3 ? 1.08 : 1.0;
    const load = Math.min(1.5, ((rawFlow.get(key) ?? 0) * junctionFactor) / Math.max(4, node.capacity));
    loadMap.set(key, load);
    totalLoad += load;
    if (load > 0.85) congestedCount++;
  }

  const avgLoad = totalLoad / graph.keys.length;
  const trafficFlow = Math.round(Math.max(18, Math.min(100, 100 - avgLoad * 58)));
  return { loadMap, trafficFlow, congestedCount };
}
