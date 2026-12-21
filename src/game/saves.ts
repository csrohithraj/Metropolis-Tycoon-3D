import {
  BUILDING_CATALOG,
  GRID_SIZE,
  LEGACY_SAVE_KEY_V1,
  SAVE_STORAGE_PREFIX,
} from './catalog';
import { DEFAULT_POLICIES, DEFAULT_SETTINGS, createInitialCityState, recomputeCityMetrics } from './simulation';
import {
  BuildingTypeId,
  CityState,
  LegacySaveDataV1,
  PlacedEntity,
  SaveDataV2,
  SaveSlotSummary,
} from './types';

export const SAVE_SLOTS = ['slot_1', 'slot_2', 'slot_3'] as const;

const LEGACY_TYPE_MAP: Record<string, BuildingTypeId> = {
  road_straight: 'road_two_lane',
  road_corner: 'road_two_lane',
  road_t: 'road_two_lane',
  road_intersection: 'road_avenue',
  house_small: 'house_small',
  res_medium: 'res_medium',
  apartment_large: 'apartment_large',
  shop_small: 'shop_small',
  commercial_block: 'commercial_block',
  office_tower: 'office_tower',
  warehouse: 'warehouse',
  factory_small: 'factory_small',
  industrial_plant: 'industrial_plant',
  park: 'park',
  trees: 'trees',
  street_decor: 'street_decor',
  clinic: 'clinic',
  fire_station: 'fire_station',
  landmark_tower: 'landmark_tower',
};

function getSlotKey(slotId: string): string {
  return `${SAVE_STORAGE_PREFIX}${slotId}`;
}

export function saveCityToSlot(state: CityState, slotId = state.slotId): { ok: boolean; savedAt: number; error?: string } {
  try {
    const savedAt = Date.now();
    const payload: SaveDataV2 = {
      version: 2,
      savedAt,
      slotId,
      cityName: state.cityName,
      mode: state.mode,
      scenarioId: state.scenarioId,
      unlimitedMoney: state.unlimitedMoney,
      day: state.day,
      money: state.money,
      loanDebt: state.loanDebt,
      peakMoney: state.peakMoney,
      totalRevenue: state.totalRevenue,
      totalExpenses: state.totalExpenses,
      population: state.population,
      currentStage: state.currentStage,
      unlockedStages: state.unlockedStages,
      unlockedQuadrants: state.unlockedQuadrants,
      entities: state.entities,
      districts: state.districts,
      policies: state.policies,
      history: state.history.slice(-60),
      settings: state.settings,
      tutorialStep: state.tutorialStep,
      scenarioCompleted: state.scenarioCompleted,
    };
    window.localStorage.setItem(getSlotKey(slotId), JSON.stringify(payload));
    return { ok: true, savedAt };
  } catch (err) {
    return {
      ok: false,
      savedAt: 0,
      error: err instanceof Error ? err.message : 'Unable to save to browser storage.',
    };
  }
}

function sanitizeEntities(raw: unknown): PlacedEntity[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const result: PlacedEntity[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const e = item as Record<string, unknown>;
    if (typeof e.id !== 'string' || !e.id) continue;
    const type = typeof e.type === 'string' && e.type in BUILDING_CATALOG ? (e.type as BuildingTypeId) : null;
    if (!type) continue;
    if (typeof e.gx !== 'number' || !Number.isInteger(e.gx) || e.gx < 0 || e.gx >= GRID_SIZE) continue;
    if (typeof e.gz !== 'number' || !Number.isInteger(e.gz) || e.gz < 0 || e.gz >= GRID_SIZE) continue;
    const key = `${e.gx},${e.gz}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push({
      id: e.id,
      type,
      gx: e.gx,
      gz: e.gz,
      rotation: e.rotation === 1 || e.rotation === 2 || e.rotation === 3 ? e.rotation : 0,
      variant: typeof e.variant === 'number' ? Math.abs(Math.floor(e.variant)) % 4 : 0,
      level: e.level === 2 || e.level === 3 ? e.level : 1,
      builtDay: typeof e.builtDay === 'number' && Number.isFinite(e.builtDay) ? Math.max(1, Math.floor(e.builtDay)) : 1,
      builtAt: 0,
      districtId: typeof e.districtId === 'string' ? e.districtId : undefined,
    });
  }
  return result;
}

/**
 * Pure migration helper converting a legacy V1 24x24 save into a V2 40x40 city centered on the plateau.
 */
export function migrateLegacyV1Save(rawV1: LegacySaveDataV1, slotId = 'slot_1'): CityState {
  const offset = 8; // Centers 24x24 inside 40x40 (8..31)
  const entities: PlacedEntity[] = [];
  const seen = new Set<string>();

  for (const e of rawV1.entities ?? []) {
    const mappedType = LEGACY_TYPE_MAP[e.type];
    if (!mappedType) continue;
    const gx = e.gx + offset;
    const gz = e.gz + offset;
    if (gx < 0 || gx >= GRID_SIZE || gz < 0 || gz >= GRID_SIZE) continue;
    const key = `${gx},${gz}`;
    if (seen.has(key)) continue;
    seen.add(key);
    entities.push({
      id: e.id,
      type: mappedType,
      gx,
      gz,
      rotation: e.rotation === 1 || e.rotation === 2 || e.rotation === 3 ? e.rotation : 0,
      variant: typeof e.variant === 'number' ? Math.abs(Math.floor(e.variant)) % 4 : 0,
      level: 1,
      builtDay: typeof e.builtDay === 'number' ? Math.max(1, Math.floor(e.builtDay)) : 1,
      builtAt: 0,
    });
  }

  const base = createInitialCityState({
    slotId,
    cityName: rawV1.cityName || 'Migrated Harbor',
    mode: 'career',
    startingMoney: typeof rawV1.money === 'number' ? Math.round(rawV1.money) : 85000,
  });

  const migrated: CityState = {
    ...base,
    day: Math.max(1, Math.floor(rawV1.day || 1)),
    peakMoney: Math.max(base.money, Math.round(rawV1.peakMoney || base.money)),
    totalRevenue: Math.max(0, Math.round(rawV1.totalRevenue || 0)),
    totalExpenses: Math.max(0, Math.round(rawV1.totalExpenses || 0)),
    population: Math.max(0, Math.round(rawV1.population || 0)),
    currentStage: Math.max(1, Math.min(6, Math.floor(rawV1.currentStage || 1))),
    unlockedStages: Array.isArray(rawV1.unlockedStages) && rawV1.unlockedStages.length > 0
      ? rawV1.unlockedStages
      : [1],
    unlockedQuadrants: ['north', 'south', 'west', 'east'],
    entities,
    history: Array.isArray(rawV1.history)
      ? rawV1.history.slice(-60).map((h) => ({
          day: h.day,
          money: h.money,
          population: h.population,
          happiness: h.happiness,
          netIncome: 0,
          trafficFlow: 90,
          landValue: 55,
        }))
      : [],
    settings: {
      ...DEFAULT_SETTINGS,
      soundEnabled: rawV1.settings?.soundEnabled ?? DEFAULT_SETTINGS.soundEnabled,
      sfxVolume: rawV1.settings?.soundVolume ?? DEFAULT_SETTINGS.sfxVolume,
      autoDayNight: rawV1.settings?.autoDayNight ?? DEFAULT_SETTINGS.autoDayNight,
      timeOfDay: rawV1.settings?.timeOfDay ?? DEFAULT_SETTINGS.timeOfDay,
      showGrid: rawV1.settings?.showGrid ?? DEFAULT_SETTINGS.showGrid,
      quality: rawV1.settings?.quality ?? DEFAULT_SETTINGS.quality,
      autoSave: rawV1.settings?.autoSave ?? DEFAULT_SETTINGS.autoSave,
    },
    tutorialStep: -1,
  };

  return recomputeCityMetrics(migrated);
}

export function loadCityFromSlot(slotId = 'slot_1'): { state: CityState | null; migratedFromV1: boolean; corrupted: boolean } {
  try {
    const raw = window.localStorage.getItem(getSlotKey(slotId));
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SaveDataV2>;
      if (parsed && parsed.version === 2) {
        const base = createInitialCityState({
          slotId,
          cityName: typeof parsed.cityName === 'string' ? parsed.cityName : 'New Harbor',
          mode: parsed.mode === 'sandbox' || parsed.mode === 'scenario' ? parsed.mode : 'career',
          scenarioId: typeof parsed.scenarioId === 'string' ? parsed.scenarioId : undefined,
          unlimitedMoney: Boolean(parsed.unlimitedMoney),
        });
        const merged: CityState = {
          ...base,
          day: typeof parsed.day === 'number' && parsed.day >= 1 ? Math.floor(parsed.day) : 1,
          money: typeof parsed.money === 'number' && Number.isFinite(parsed.money) ? Math.round(parsed.money) : base.money,
          loanDebt: typeof parsed.loanDebt === 'number' && parsed.loanDebt >= 0 ? Math.round(parsed.loanDebt) : 0,
          peakMoney: typeof parsed.peakMoney === 'number' ? Math.round(parsed.peakMoney) : base.money,
          totalRevenue: typeof parsed.totalRevenue === 'number' ? Math.round(parsed.totalRevenue) : 0,
          totalExpenses: typeof parsed.totalExpenses === 'number' ? Math.round(parsed.totalExpenses) : 0,
          population: typeof parsed.population === 'number' ? Math.max(0, Math.round(parsed.population)) : 0,
          currentStage: typeof parsed.currentStage === 'number' ? Math.max(1, Math.min(6, Math.floor(parsed.currentStage))) : 1,
          unlockedStages: Array.isArray(parsed.unlockedStages) ? parsed.unlockedStages : base.unlockedStages,
          unlockedQuadrants: Array.isArray(parsed.unlockedQuadrants) ? parsed.unlockedQuadrants : base.unlockedQuadrants,
          entities: sanitizeEntities(parsed.entities),
          districts: Array.isArray(parsed.districts) && parsed.districts.length > 0 ? parsed.districts : base.districts,
          policies: { ...DEFAULT_POLICIES, ...(parsed.policies ?? {}) },
          history: Array.isArray(parsed.history) ? parsed.history.slice(-60) : [],
          settings: { ...DEFAULT_SETTINGS, ...(parsed.settings ?? {}) },
          tutorialStep: typeof parsed.tutorialStep === 'number' ? parsed.tutorialStep : -1,
          scenarioCompleted: Boolean(parsed.scenarioCompleted),
        };
        return { state: recomputeCityMetrics(merged), migratedFromV1: false, corrupted: false };
      }
      return { state: null, migratedFromV1: false, corrupted: true };
    }

    // Fallback check for legacy V1 save when loading slot_1
    if (slotId === 'slot_1') {
      const legacyRaw = window.localStorage.getItem(LEGACY_SAVE_KEY_V1);
      if (legacyRaw) {
        const parsedLegacy = JSON.parse(legacyRaw) as LegacySaveDataV1;
        if (parsedLegacy && parsedLegacy.version === 1) {
          return { state: migrateLegacyV1Save(parsedLegacy, slotId), migratedFromV1: true, corrupted: false };
        }
      }
    }

    return { state: null, migratedFromV1: false, corrupted: false };
  } catch {
    return { state: null, migratedFromV1: false, corrupted: true };
  }
}

export function listSaveSlots(): SaveSlotSummary[] {
  return SAVE_SLOTS.map((slotId) => {
    try {
      const raw = window.localStorage.getItem(getSlotKey(slotId));
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<SaveDataV2>;
        if (parsed && parsed.version === 2) {
          return {
            slotId,
            exists: true,
            cityName: parsed.cityName || 'Saved City',
            mode: parsed.mode === 'sandbox' || parsed.mode === 'scenario' ? parsed.mode : 'career',
            day: parsed.day ?? 1,
            population: parsed.population ?? 0,
            money: parsed.money ?? 0,
            savedAt: parsed.savedAt ?? Date.now(),
            version: 2,
          };
        }
      }
      if (slotId === 'slot_1') {
        const legacyRaw = window.localStorage.getItem(LEGACY_SAVE_KEY_V1);
        if (legacyRaw) {
          const parsedLegacy = JSON.parse(legacyRaw) as LegacySaveDataV1;
          if (parsedLegacy && parsedLegacy.version === 1) {
            return {
              slotId,
              exists: true,
              cityName: `${parsedLegacy.cityName || 'Legacy City'} (V1)`,
              mode: 'career',
              day: parsedLegacy.day ?? 1,
              population: parsedLegacy.population ?? 0,
              money: parsedLegacy.money ?? 0,
              savedAt: parsedLegacy.savedAt ?? Date.now(),
              version: 1,
            };
          }
        }
      }
    } catch {
      // Ignore invalid slot data
    }
    return {
      slotId,
      exists: false,
      cityName: 'Empty Slot',
      mode: 'career',
      day: 0,
      population: 0,
      money: 0,
      savedAt: 0,
      version: 2,
    };
  });
}

export function deleteSaveSlot(slotId: string): void {
  try {
    window.localStorage.removeItem(getSlotKey(slotId));
  } catch {
    // Ignore storage removal errors
  }
}

export function getMostRecentSaveSlot(): string | null {
  const existing = listSaveSlots().filter((s) => s.exists);
  if (existing.length === 0) return null;
  existing.sort((a, b) => b.savedAt - a.savedAt);
  return existing[0].slotId;
}
