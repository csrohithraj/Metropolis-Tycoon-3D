import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildEntityMap,
  computeRoadDragLine,
  getRoadMask,
  gridToWorld,
  isTileUnlocked,
  terrainHeightAt,
  worldToGrid,
} from './grid';
import { buildRoadGraph, findRoadPath } from './roadGraph';
import { advanceSimulationDay, createInitialCityState, recomputeCityMetrics } from './simulation';
import { migrateLegacyV1Save } from './saves';
import { LegacySaveDataV1, PlacedEntity } from './types';

test('grid <-> world coordinate conversion round-trips accurately', () => {
  for (const [gx, gz] of [
    [0, 0],
    [19, 19],
    [39, 39],
    [12, 27],
  ]) {
    const { x, z } = gridToWorld(gx, gz);
    const back = worldToGrid(x, z);
    assert.equal(back.gx, gx);
    assert.equal(back.gz, gz);
  }
});

test('terrain buildable plateau stays flat at y=0 while distant hills rise and south slopes to bay', () => {
  assert.equal(terrainHeightAt(0, 0), 0);
  assert.equal(terrainHeightAt(40, -40), 0);
  assert.ok(terrainHeightAt(0, -88) > 2, 'North ridge should rise into hills');
  assert.ok(terrainHeightAt(0, 72) < -1, 'South coast should slope into the bay');
});

test('core 20x20 sector is unlocked initially and quadrants unlock properly', () => {
  assert.equal(isTileUnlocked(19, 19, []), true);
  assert.equal(isTileUnlocked(5, 19, []), false);
  assert.equal(isTileUnlocked(5, 19, ['west']), true);
  assert.equal(isTileUnlocked(19, 35, []), false);
  assert.equal(isTileUnlocked(19, 35, ['south']), true);
});

test('computeRoadDragLine returns orthogonal L-shaped path', () => {
  const path = computeRoadDragLine(10, 10, 14, 12);
  assert.equal(path[0].gx, 10);
  assert.equal(path[0].gz, 10);
  assert.equal(path[path.length - 1].gx, 14);
  assert.equal(path[path.length - 1].gz, 12);
  assert.equal(path.length, 7); // 5 horizontal + 2 vertical
});

test('road graph bitmasking and BFS shortest-path routing work on connected roads', () => {
  const entities: PlacedEntity[] = [
    { id: 'r1', type: 'road_two_lane', gx: 15, gz: 15, rotation: 0, variant: 0, level: 1, builtDay: 1, builtAt: 0 },
    { id: 'r2', type: 'road_two_lane', gx: 16, gz: 15, rotation: 0, variant: 0, level: 1, builtDay: 1, builtAt: 0 },
    { id: 'r3', type: 'road_two_lane', gx: 17, gz: 15, rotation: 0, variant: 0, level: 1, builtDay: 1, builtAt: 0 },
    { id: 'r4', type: 'road_two_lane', gx: 16, gz: 16, rotation: 0, variant: 0, level: 1, builtDay: 1, builtAt: 0 },
    { id: 'r5', type: 'road_two_lane', gx: 16, gz: 14, rotation: 0, variant: 0, level: 1, builtDay: 1, builtAt: 0 },
    { id: 'iso', type: 'road_two_lane', gx: 25, gz: 25, rotation: 0, variant: 0, level: 1, builtDay: 1, builtAt: 0 },
  ];

  const map = buildEntityMap(entities);
  const mask = getRoadMask(16, 15, map);
  assert.equal(mask.count, 4);
  assert.equal(mask.n && mask.e && mask.s && mask.w, true);

  const graph = buildRoadGraph(entities);
  const route = findRoadPath(graph, '15,15', '17,15');
  assert.deepEqual(route, ['15,15', '16,15', '17,15']);
  assert.deepEqual(findRoadPath(graph, '15,15', '25,25'), []);
});

test('economy, population, utilities, and tax rate adjustments affect real calculations', () => {
  let state = createInitialCityState({ mode: 'career', startingMoney: 50000 });
  const extra: PlacedEntity[] = [
    { id: 'p1', type: 'solar_array', gx: 16, gz: 13, rotation: 0, variant: 0, level: 1, builtDay: 1, builtAt: 0 },
    { id: 'w1', type: 'water_tower', gx: 17, gz: 13, rotation: 0, variant: 0, level: 1, builtDay: 1, builtAt: 0 },
    { id: 'h1', type: 'res_medium', gx: 16, gz: 15, rotation: 0, variant: 0, level: 1, builtDay: 1, builtAt: 0 },
    { id: 'c1', type: 'shop_small', gx: 17, gz: 15, rotation: 0, variant: 0, level: 1, builtDay: 1, builtAt: 0 },
  ];
  state = recomputeCityMetrics({ ...state, entities: [...state.entities, ...extra], population: 40 });
  assert.ok(state.utilities.powerRatio > 0.99);
  assert.ok(state.utilities.waterRatio > 0.99);

  const baseIncome = state.economy.totalIncome;
  const highTaxState = recomputeCityMetrics({
    ...state,
    policies: { ...state.policies, taxResidential: 15, taxCommercial: 15 },
  });
  assert.ok(highTaxState.economy.totalIncome > baseIncome, 'Higher taxes should raise immediate tax revenue');
  assert.ok(
    highTaxState.services.avgHappiness < state.services.avgHappiness,
    'Higher taxes should lower citizen happiness'
  );
  assert.ok(
    highTaxState.demand.residential < state.demand.residential,
    'Higher taxes should reduce residential demand'
  );

  // Advance day grows population toward housing capacity and records history
  const stepped = advanceSimulationDay(state);
  assert.equal(stepped.state.day, state.day + 1);
  assert.ok(stepped.state.population > 40);
  assert.equal(stepped.state.history.length, 1);
});

test('legacy V1 24x24 save migrates cleanly into V2 40x40 centered plateau', () => {
  const v1: LegacySaveDataV1 = {
    version: 1,
    savedAt: Date.now(),
    cityName: 'Old Harbor',
    day: 12,
    money: 64200,
    peakMoney: 71000,
    totalRevenue: 19000,
    totalExpenses: 4800,
    population: 145,
    currentStage: 3,
    unlockedStages: [1, 2, 3],
    debtDays: 0,
    entities: [
      { id: 'old_r', type: 'road_straight', gx: 10, gz: 10, rotation: 0, variant: 0, builtDay: 1, builtAt: 0 },
      { id: 'old_h', type: 'house_small', gx: 11, gz: 10, rotation: 1, variant: 2, builtDay: 2, builtAt: 0 },
      { id: 'old_o', type: 'office_tower', gx: 12, gz: 10, rotation: 0, variant: 1, builtDay: 8, builtAt: 0 },
    ],
    history: [{ day: 1, money: 50000, population: 10, happiness: 70 }],
    settings: { soundEnabled: true, soundVolume: 0.6, quality: 'high' },
  };

  const migrated = migrateLegacyV1Save(v1);
  assert.equal(migrated.cityName, 'Old Harbor');
  assert.equal(migrated.day, 12);
  assert.equal(migrated.population, 145);
  assert.equal(migrated.entities.length, 3);
  assert.equal(migrated.entities[0].type, 'road_two_lane');
  assert.equal(migrated.entities[0].gx, 18); // 10 + 8 center offset
  assert.equal(migrated.entities[0].gz, 18);
  assert.equal(migrated.entities[2].type, 'office_tower');
});
