import {
  BUILDING_CATALOG,
  LOAN_DAILY_INTEREST_RATE,
  MAX_HISTORY_POINTS,
  STARTING_BALANCE,
  isRoadType,
} from './catalog';
import { buildEntityMap, hasAdjacentRoad, tileKey } from './grid';
import { buildRoadGraph, computeTrafficLoads } from './roadGraph';
import { DISTRICT_PALETTE, SCENARIOS, STAGES, getStageDefinition } from './stages';
import {
  BuildingTypeId,
  CityState,
  DemandState,
  DemographicsState,
  District,
  EconomyBreakdown,
  GameMode,
  GameSettings,
  PlacedEntity,
  PolicySettings,
  ServicesState,
  TileMetrics,
  UtilitiesState,
} from './types';

export const DEFAULT_POLICIES: PolicySettings = {
  taxResidential: 9,
  taxCommercial: 9,
  taxIndustrial: 9,
  taxOffice: 9,
  budgetUtilities: 100,
  budgetHealth: 100,
  budgetEducation: 100,
  budgetSafety: 100,
  budgetTransit: 100,
};

export const DEFAULT_SETTINGS: GameSettings = {
  soundEnabled: true,
  sfxVolume: 0.5,
  ambientVolume: 0.35,
  autoDayNight: true,
  timeOfDay: 10.2, // Crisp late-morning coastal daylight
  weather: 'clear',
  autoWeather: true,
  showGrid: true,
  quality: 'high',
  autoSave: true,
  speed: 1,
};

export function createInitialCityState(options: {
  slotId?: string;
  cityName?: string;
  mode?: GameMode;
  scenarioId?: string;
  unlimitedMoney?: boolean;
  startingMoney?: number;
  settings?: GameSettings;
}): CityState {
  const mode = options.mode ?? 'career';
  const scenario = options.scenarioId ? SCENARIOS.find((s) => s.id === options.scenarioId) : undefined;
  const startMoney = options.startingMoney ?? scenario?.startingMoney ?? STARTING_BALANCE;
  const unlockAllLand = mode === 'sandbox' || Boolean(scenario?.unlockAllLand);
  const unlockedQuadrants = unlockAllLand ? ['north', 'south', 'west', 'east'] : [];
  const unlockedStages = mode === 'sandbox' ? STAGES.map((s) => s.stage) : [1];

  const baseEntities = scenario ? createScenarioStarterEntities(scenario.id) : createStarterHighwayEntities();
  const baseDistricts: District[] = [
    {
      id: 'dist_central',
      name: 'Harbor Core',
      color: DISTRICT_PALETTE[0],
      taxMod: 0,
      ecoPolicy: false,
      highRiseBan: false,
      transitPriority: false,
    },
  ];

  const state: CityState = {
    slotId: options.slotId ?? 'slot_1',
    cityName: options.cityName?.trim() || (scenario ? scenario.name : 'New Harbor'),
    mode,
    scenarioId: scenario?.id,
    unlimitedMoney: Boolean(options.unlimitedMoney && mode === 'sandbox'),
    day: 1,
    money: startMoney,
    loanDebt: 0,
    peakMoney: startMoney,
    totalRevenue: 0,
    totalExpenses: 0,
    population: 0,
    housingCapacity: 0,
    jobs: 0,
    currentStage: mode === 'sandbox' ? 6 : 1,
    unlockedStages,
    unlockedQuadrants,
    entities: baseEntities,
    districts: baseDistricts,
    policies: { ...DEFAULT_POLICIES },
    history: [],
    settings: {
      ...(options.settings ?? DEFAULT_SETTINGS),
      weather: scenario?.weather ?? (options.settings?.weather ?? DEFAULT_SETTINGS.weather),
    },
    tutorialStep: mode === 'career' && !scenario ? 0 : -1,
    scenarioCompleted: false,
    economy: emptyEconomy(),
    utilities: emptyUtilities(),
    services: emptyServices(),
    demographics: emptyDemographics(),
    demand: emptyDemand(),
    tileMetrics: {},
  };

  return recomputeCityMetrics(state);
}

function emptyEconomy(): EconomyBreakdown {
  return {
    residentialTax: 0,
    commercialIncome: 0,
    officeIncome: 0,
    industrialIncome: 0,
    tourismIncome: 0,
    transitIncome: 0,
    utilityExpenses: 0,
    serviceExpenses: 0,
    roadExpenses: 0,
    loanInterest: 0,
    totalIncome: 0,
    totalExpenses: 0,
    netIncome: 0,
    cityValue: 0,
  };
}

function emptyUtilities(): UtilitiesState {
  return {
    powerProduced: 0,
    powerUsed: 0,
    waterProduced: 0,
    waterUsed: 0,
    wasteCapacity: 0,
    wasteProduced: 0,
    powerRatio: 1,
    waterRatio: 1,
    wasteRatio: 1,
  };
}

function emptyServices(): ServicesState {
  return {
    healthcareCoverage: 0,
    educationCoverage: 0,
    safetyCoverage: 0,
    transitCoverage: 0,
    parkCoverage: 0,
    avgLandValue: 50,
    avgPollution: 0,
    trafficFlow: 100,
    congestedRoadCount: 0,
    avgHappiness: 65,
  };
}

function emptyDemographics(): DemographicsState {
  return {
    children: 0,
    students: 0,
    workers: 0,
    seniors: 0,
    employed: 0,
    unemploymentRate: 0,
    educationLevel: 0,
  };
}

function emptyDemand(): DemandState {
  return {
    residential: 65,
    commercial: 40,
    office: 20,
    industrial: 45,
    reasons: {
      residential: 'New settlement attracts pioneering families.',
      commercial: 'Residents need shops and local services.',
      office: 'Grow population and education to unlock office demand.',
      industrial: 'Freight and manufacturing jobs anchor early growth.',
    },
  };
}

export function computeLevelMultiplier(level: 1 | 2 | 3): number {
  if (level === 2) return 1.55;
  if (level === 3) return 2.25;
  return 1.0;
}

export function recomputeCityMetrics(state: CityState): CityState {
  const entityMap = buildEntityMap(state.entities);
  const districtMap = new Map(state.districts.map((d) => [d.id, d]));

  // Utility totals with budget scaling
  const utilBudgetFactor = state.policies.budgetUtilities / 100;
  let powerProduced = 0;
  let powerUsed = 0;
  let waterProduced = 0;
  let waterUsed = 0;
  let wasteCapacity = 0;
  let wasteProduced = 0;

  let housingCapacity = 0;
  let totalJobs = 0;
  let officeJobs = 0;
  let commercialJobs = 0;
  let industrialJobs = 0;
  let cityValue = 0;
  let tourismSum = 0;

  for (const ent of state.entities) {
    const def = BUILDING_CATALOG[ent.type];
    const lvl = computeLevelMultiplier(ent.level);
    cityValue += Math.round(def.cost * lvl * 0.85);

    if (def.powerDelta > 0) powerProduced += def.powerDelta * utilBudgetFactor;
    else powerUsed += Math.abs(def.powerDelta) * lvl;

    if (def.waterDelta > 0) waterProduced += def.waterDelta * utilBudgetFactor;
    else waterUsed += Math.abs(def.waterDelta) * lvl;

    if (def.wasteDelta > 0) wasteCapacity += def.wasteDelta * utilBudgetFactor;
    else wasteProduced += Math.abs(def.wasteDelta) * lvl;

    if (def.category === 'residential') {
      housingCapacity += Math.round(def.housing * lvl);
    } else if (def.jobs > 0) {
      const jobsHere = Math.round(def.jobs * (def.category === 'commercial' || def.category === 'industrial' ? lvl : 1));
      totalJobs += jobsHere;
      if (def.isOffice) officeJobs += jobsHere;
      else if (def.category === 'commercial') commercialJobs += jobsHere;
      else if (def.category === 'industrial') industrialJobs += jobsHere;
    }

    if (def.tourismValue) {
      tourismSum += def.tourismValue * (ent.level > 1 ? 1.25 : 1);
    }
  }

  const powerRatio = powerUsed <= 0 ? 1 : Math.min(1, powerProduced / powerUsed);
  const waterRatio = waterUsed <= 0 ? 1 : Math.min(1, waterProduced / waterUsed);
  // Small towns receive modest regional waste pickup (30 units) before needing dedicated recycling facilities
  const effectiveWasteCapacity = wasteCapacity + 30;
  const wasteRatio = wasteProduced <= 0 ? 1 : Math.min(1, effectiveWasteCapacity / wasteProduced);

  const utilities: UtilitiesState = {
    powerProduced: Math.round(powerProduced),
    powerUsed: Math.round(powerUsed),
    waterProduced: Math.round(waterProduced),
    waterUsed: Math.round(waterUsed),
    wasteCapacity: Math.round(wasteCapacity),
    wasteProduced: Math.round(wasteProduced),
    powerRatio,
    waterRatio,
    wasteRatio,
  };

  // Spatial service coverage & pollution/land value pass
  const emitters = state.entities.filter((e) => {
    const def = BUILDING_CATALOG[e.type];
    return Boolean(def.serviceRadius || def.pollution !== 0 || def.landValueBonus !== 0);
  });

  const transitByTile = new Map<string, number>();
  const tileMetrics: Record<string, TileMetrics> = {};

  const healthBudget = state.policies.budgetHealth / 100;
  const eduBudget = state.policies.budgetEducation / 100;
  const safetyBudget = state.policies.budgetSafety / 100;
  const transitBudget = state.policies.budgetTransit / 100;

  let sumHealth = 0;
  let sumEdu = 0;
  let sumSafety = 0;
  let sumTransit = 0;
  let sumPark = 0;
  let sumLandVal = 0;
  let sumPollution = 0;
  let activeCount = 0;

  for (const ent of state.entities) {
    const def = BUILDING_CATALOG[ent.type];
    let pollution = 0;
    let landValue = 42;
    let healthcare = 0;
    let education = 0;
    let safety = 0;
    let transit = 0;
    let park = 0;
    let hasPower = powerProduced > 0 && powerRatio >= 0.45;
    let hasWater = waterProduced > 0 && waterRatio >= 0.45;

    // Gentle coastal bonus near southern bay (+Z)
    if (ent.gz >= 30) landValue += Math.min(16, (ent.gz - 29) * 1.8);
    if (ent.gz <= 8) landValue += Math.min(10, (9 - ent.gz) * 1.1);

    for (const src of emitters) {
      const sDef = BUILDING_CATALOG[src.type];
      const dist = Math.hypot(ent.gx - src.gx, ent.gz - src.gz);

      if (sDef.pollution !== 0 && dist <= 8.5) {
        const falloff = Math.max(0, 1 - dist / 8.5);
        pollution += sDef.pollution * falloff;
      }

      if (sDef.landValueBonus !== 0 && dist <= 9) {
        const falloff = Math.max(0, 1 - dist / 9);
        landValue += sDef.landValueBonus * falloff;
      }

      if (sDef.serviceRadius && dist <= sDef.serviceRadius) {
        const falloff = 0.45 + 0.55 * (1 - dist / sDef.serviceRadius);
        if (sDef.serviceKind === 'healthcare') healthcare = Math.max(healthcare, falloff * healthBudget);
        if (sDef.serviceKind === 'education') education = Math.max(education, falloff * eduBudget);
        if (sDef.serviceKind === 'fire' || sDef.serviceKind === 'police') {
          safety = Math.max(safety, falloff * safetyBudget);
        }
        if (sDef.serviceKind === 'transit') transit = Math.max(transit, falloff * transitBudget);
        if (sDef.serviceKind === 'park' || sDef.serviceKind === 'landmark') {
          park = Math.max(park, falloff);
        }
        if (sDef.serviceKind === 'power') hasPower = true;
        if (sDef.serviceKind === 'water') hasWater = true;
      }
    }

    const district = ent.districtId ? districtMap.get(ent.districtId) : undefined;
    if (district?.ecoPolicy) {
      pollution *= 0.72;
      landValue += 5;
    }

    const clampedPollution = Math.max(0, Math.min(100, pollution * 2.2));
    const clampedLandVal = Math.max(10, Math.min(100, landValue - clampedPollution * 0.45));
    const hasRoad = !def.requiresRoad || hasAdjacentRoad(ent.gx, ent.gz, entityMap);

    const key = tileKey(ent.gx, ent.gz);
    if (transit > 0) transitByTile.set(key, transit);

    tileMetrics[key] = {
      landValue: Math.round(clampedLandVal),
      pollution: Math.round(clampedPollution),
      happiness: 0, // populated below
      hasRoad,
      hasPower: hasPower && powerProduced > 0,
      hasWater: hasWater && waterProduced > 0,
      healthcare: Math.round(Math.min(1, healthcare) * 100),
      education: Math.round(Math.min(1, education) * 100),
      safety: Math.round(Math.min(1, safety) * 100),
      transit: Math.round(Math.min(1, transit) * 100),
      trafficLoad: 0,
    };

    if (def.category === 'residential' || def.category === 'commercial' || def.category === 'industrial') {
      activeCount++;
      sumHealth += Math.min(1, healthcare);
      sumEdu += Math.min(1, education);
      sumSafety += Math.min(1, safety);
      sumTransit += Math.min(1, transit);
      sumPark += Math.min(1, park);
      sumLandVal += clampedLandVal;
      sumPollution += clampedPollution;
    }
  }

  // Real road graph traffic congestion calculation
  const weatherRainPenalty =
    state.settings.weather === 'storm' ? 1.24 : state.settings.weather === 'rain' ? 1.12 : 1.0;
  const roadGraph = buildRoadGraph(state.entities);
  const { loadMap, trafficFlow, congestedCount } = computeTrafficLoads(
    roadGraph,
    state.entities,
    transitByTile,
    weatherRainPenalty
  );

  for (const [rKey, load] of loadMap.entries()) {
    const existing = tileMetrics[rKey];
    if (existing) {
      existing.trafficLoad = load;
    } else {
      tileMetrics[rKey] = {
        landValue: 45,
        pollution: 0,
        happiness: 65,
        hasRoad: true,
        hasPower: powerProduced > 0,
        hasWater: waterProduced > 0,
        healthcare: 0,
        education: 0,
        safety: 0,
        transit: Math.round((transitByTile.get(rKey) ?? 0) * 100),
        trafficLoad: load,
      };
    }
  }

  // Happiness computation
  const avgTax =
    (state.policies.taxResidential +
      state.policies.taxCommercial +
      state.policies.taxIndustrial +
      state.policies.taxOffice) /
    4;
  const taxPenalty = (avgTax - 9) * 2.4;
  const powerPenalty = powerUsed > 0 ? (1 - powerRatio) * 32 : 0;
  const waterPenalty = waterUsed > 0 ? (1 - waterRatio) * 28 : 0;
  const wastePenalty = wasteProduced > 0 ? (1 - wasteRatio) * 18 : 0;
  const trafficPenalty = (100 - trafficFlow) * 0.25;

  let happySum = 0;
  let happyWeight = 0;
  for (const ent of state.entities) {
    const def = BUILDING_CATALOG[ent.type];
    const key = tileKey(ent.gx, ent.gz);
    const m = tileMetrics[key];
    if (!m) continue;

    let h = 56;
    h += (m.healthcare / 100) * 14;
    h += (m.education / 100) * 12;
    h += (m.safety / 100) * 10;
    h += (m.transit / 100) * 8;
    h += (m.landValue - 45) * 0.28;
    h -= m.pollution * 0.42;
    h -= taxPenalty;
    h -= powerPenalty + waterPenalty + wastePenalty + trafficPenalty;
    if (!m.hasRoad) h -= 22;
    if (ent.districtId) {
      const dist = districtMap.get(ent.districtId);
      if (dist) h -= dist.taxMod * 2.0;
    }

    const clamped = Math.max(8, Math.min(100, Math.round(h)));
    m.happiness = clamped;

    if (def.category === 'residential') {
      const w = def.housing * computeLevelMultiplier(ent.level);
      happySum += clamped * w;
      happyWeight += w;
    }
  }

  const avgHappiness = happyWeight > 0 ? Math.round(happySum / happyWeight) : Math.max(30, Math.min(90, Math.round(64 - taxPenalty)));

  const services: ServicesState = {
    healthcareCoverage: activeCount > 0 ? Math.round((sumHealth / activeCount) * 100) : 0,
    educationCoverage: activeCount > 0 ? Math.round((sumEdu / activeCount) * 100) : 0,
    safetyCoverage: activeCount > 0 ? Math.round((sumSafety / activeCount) * 100) : 0,
    transitCoverage: activeCount > 0 ? Math.round((sumTransit / activeCount) * 100) : 0,
    parkCoverage: activeCount > 0 ? Math.round((sumPark / activeCount) * 100) : 0,
    avgLandValue: activeCount > 0 ? Math.round(sumLandVal / activeCount) : 50,
    avgPollution: activeCount > 0 ? Math.round(sumPollution / activeCount) : 0,
    trafficFlow,
    congestedRoadCount: congestedCount,
    avgHappiness,
  };

  // Demographics
  const pop = Math.max(0, Math.round(state.population));
  const children = Math.round(pop * 0.17);
  const students = Math.round(pop * 0.14);
  const seniors = Math.round(pop * 0.15);
  const workers = Math.max(0, pop - children - students - seniors);
  const employed = Math.min(workers, Math.round(totalJobs * 0.96));
  const unemploymentRate = workers > 0 ? Math.round(((workers - employed) / workers) * 100) : 0;

  const demographics: DemographicsState = {
    children,
    students,
    workers,
    seniors,
    employed,
    unemploymentRate,
    educationLevel: Math.min(100, Math.round(24 + services.educationCoverage * 0.72)),
  };

  // Interconnected Demand
  const housingTightness = housingCapacity > 0 ? (housingCapacity - pop) / Math.max(1, housingCapacity) : 0;
  const resDemand = Math.max(
    -100,
    Math.min(
      100,
      Math.round(
        52 +
          (totalJobs - workers) * 0.65 -
          (housingCapacity > pop + 40 ? 22 : -18) +
          (avgHappiness - 55) * 0.9 -
          (state.policies.taxResidential - 9) * 6 -
          powerPenalty * 0.8 -
          waterPenalty * 0.7
      )
    )
  );

  const comTarget = pop * 0.28;
  const comDemand = Math.max(
    -100,
    Math.min(
      100,
      Math.round(
        38 +
          (comTarget - commercialJobs) * 0.9 -
          (state.policies.taxCommercial - 9) * 6 +
          (trafficFlow - 70) * 0.45
      )
    )
  );

  const officeDemand = Math.max(
    -100,
    Math.min(
      100,
      Math.round(
        -10 +
          demographics.educationLevel * 0.95 +
          Math.min(40, pop * 0.04) -
          officeJobs * 0.25 -
          (state.policies.taxOffice - 9) * 7
      )
    )
  );

  const indDemand = Math.max(
    -100,
    Math.min(
      100,
      Math.round(
        48 +
          (workers - industrialJobs * 0.8 - commercialJobs * 0.6) * 0.6 -
          (state.policies.taxIndustrial - 9) * 6
      )
    )
  );

  const demand: DemandState = {
    residential: resDemand,
    commercial: comDemand,
    office: officeDemand,
    industrial: indDemand,
    reasons: {
      residential:
        powerRatio < 0.75 || waterRatio < 0.75
          ? 'Utility shortages are slowing new residents.'
          : resDemand > 30
            ? 'Available jobs and livability attract households.'
            : housingTightness > 0.35
              ? 'Plenty of empty homes are currently available.'
              : 'Balanced housing market.',
      commercial:
        comDemand > 30
          ? 'Growing population needs more shops and dining.'
          : trafficFlow < 65
            ? 'Traffic congestion is dampening retail growth.'
            : 'Retail demand is currently satisfied.',
      office:
        demographics.educationLevel < 45
          ? 'Build schools or a university to attract offices.'
          : officeDemand > 20
            ? 'Educated workforce is driving office tower demand.'
            : 'Moderate corporate demand.',
      industrial:
        indDemand > 25
          ? 'Local economy needs warehouses and production jobs.'
          : 'Freight and manufacturing supply is stable.',
    },
  };

  // Economy breakdown
  const happinessFactor = Math.max(0.55, Math.min(1.28, 0.55 + (avgHappiness / 100) * 0.73));
  const trafficFactor = Math.max(0.65, Math.min(1.05, 0.65 + (trafficFlow / 100) * 0.4));
  const workerRatio = totalJobs > 0 ? Math.min(1.05, workers / Math.max(1, totalJobs * 0.65)) : 0.4;
  const occRatio = housingCapacity > 0 ? Math.min(1, pop / housingCapacity) : 0;

  let residentialTax = 0;
  let commercialIncome = 0;
  let officeIncome = 0;
  let industrialIncome = 0;
  let utilityExpenses = 0;
  let serviceExpenses = 0;
  let roadExpenses = 0;

  for (const ent of state.entities) {
    const def = BUILDING_CATALOG[ent.type];
    const lvl = computeLevelMultiplier(ent.level);
    const key = tileKey(ent.gx, ent.gz);
    const m = tileMetrics[key];
    const roadMul = m?.hasRoad ? 1.0 : 0.35;
    const utilMul = (0.45 + 0.55 * powerRatio) * (0.55 + 0.45 * waterRatio);
    const dist = ent.districtId ? districtMap.get(ent.districtId) : undefined;
    const distTaxMod = dist?.taxMod ?? 0;

    if (def.category === 'roads') {
      roadExpenses += def.upkeep;
    } else if (def.category === 'utilities') {
      utilityExpenses += def.upkeep * utilBudgetFactor;
    } else if (def.category === 'services') {
      const b =
        def.serviceKind === 'healthcare'
          ? healthBudget
          : def.serviceKind === 'education'
            ? eduBudget
            : safetyBudget;
      serviceExpenses += def.upkeep * b;
    } else if (def.category === 'transit') {
      serviceExpenses += def.upkeep * transitBudget;
    } else {
      serviceExpenses += def.upkeep;
    }

    if (def.category === 'residential') {
      const rate = Math.max(2, state.policies.taxResidential + distTaxMod) / 9;
      residentialTax += def.housing * lvl * def.taxIncome * occRatio * rate * happinessFactor * roadMul;
    } else if (def.isOffice) {
      const rate = Math.max(2, state.policies.taxOffice + distTaxMod) / 9;
      officeIncome += def.taxIncome * lvl * rate * workerRatio * happinessFactor * trafficFactor * utilMul * roadMul;
    } else if (def.category === 'commercial') {
      const rate = Math.max(2, state.policies.taxCommercial + distTaxMod) / 9;
      commercialIncome += def.taxIncome * lvl * rate * happinessFactor * trafficFactor * utilMul * roadMul;
    } else if (def.category === 'industrial') {
      const rate = Math.max(2, state.policies.taxIndustrial + distTaxMod) / 9;
      industrialIncome += def.taxIncome * lvl * rate * (0.55 + 0.45 * workerRatio) * utilMul * roadMul;
    }
  }

  const tourismIncome = Math.round(tourismSum * happinessFactor * (0.6 + (trafficFlow / 100) * 0.4) * 3.8);
  const transitIncome = Math.round((services.transitCoverage / 100) * pop * 0.9 * transitBudget);
  const loanInterest = Math.round(state.loanDebt * LOAN_DAILY_INTEREST_RATE);

  const rTax = Math.round(residentialTax);
  const cTax = Math.round(commercialIncome);
  const oTax = Math.round(officeIncome);
  const iTax = Math.round(industrialIncome);
  const uExp = Math.round(utilityExpenses);
  const sExp = Math.round(serviceExpenses);
  const rExp = Math.round(roadExpenses);
  const totalIncome = rTax + cTax + oTax + iTax + tourismIncome + transitIncome;
  const totalExpenses = uExp + sExp + rExp + loanInterest;

  const economy: EconomyBreakdown = {
    residentialTax: rTax,
    commercialIncome: cTax,
    officeIncome: oTax,
    industrialIncome: iTax,
    tourismIncome,
    transitIncome,
    utilityExpenses: uExp,
    serviceExpenses: sExp,
    roadExpenses: rExp,
    loanInterest,
    totalIncome,
    totalExpenses,
    netIncome: totalIncome - totalExpenses,
    cityValue,
  };

  return {
    ...state,
    housingCapacity,
    jobs: totalJobs,
    economy,
    utilities,
    services,
    demographics,
    demand,
    tileMetrics,
  };
}

export interface TickResult {
  state: CityState;
  stageUnlocked?: number;
  upgradedCount: number;
  scenarioWon?: boolean;
}

export function advanceSimulationDay(prevState: CityState): TickResult {
  const pre = recomputeCityMetrics(prevState);

  // Population movement toward housing capacity influenced by happiness, demand, and utilities
  const desirability =
    Math.max(0.35, Math.min(1.0, 0.42 + (pre.services.avgHappiness / 100) * 0.72)) *
    (0.45 + 0.55 * pre.utilities.powerRatio) *
    (0.5 + 0.5 * pre.utilities.waterRatio);
  const targetPop = Math.round(pre.housingCapacity * Math.min(1, desirability));
  const diff = targetPop - pre.population;
  const stepPop =
    diff > 0
      ? Math.max(1, Math.ceil(diff * (0.22 + Math.max(0, pre.demand.residential) * 0.002)))
      : diff < 0
        ? -Math.max(1, Math.ceil(Math.abs(diff) * 0.14))
        : 0;
  const nextPopulation = Math.max(0, pre.population + stepPop);

  // Treasury update
  const nextMoney = pre.unlimitedMoney
    ? pre.money
    : Math.round(pre.money + pre.economy.netIncome);
  const nextRevenue = pre.totalRevenue + pre.economy.totalIncome;
  const nextExpenses = pre.totalExpenses + pre.economy.totalExpenses;
  const nextPeak = Math.max(pre.peakMoney, nextMoney);
  const nextDay = pre.day + 1;

  // Dynamic building upgrades (Lv1 -> Lv2 -> Lv3)
  let upgradedCount = 0;
  const nextEntities = pre.entities.map((ent) => {
    const def = BUILDING_CATALOG[ent.type];
    if (!def.canUpgrade || ent.level >= 3) return ent;
    const age = nextDay - ent.builtDay;
    const m = pre.tileMetrics[tileKey(ent.gx, ent.gz)];
    if (!m || !m.hasRoad || !m.hasPower || !m.hasWater) return ent;

    const district = ent.districtId ? pre.districts.find((d) => d.id === ent.districtId) : undefined;
    if (district?.highRiseBan && ent.level >= 2) return ent;

    const needLandVal = ent.level === 1 ? 52 : 68;
    const needAge = ent.level === 1 ? 5 : 14;
    if (age >= needAge && m.landValue >= needLandVal && m.happiness >= 60 && upgradedCount < 2) {
      upgradedCount++;
      return { ...ent, level: (ent.level + 1) as 1 | 2 | 3 };
    }
    return ent;
  });

  // Weather evolution when autoWeather is active
  let nextWeather = pre.settings.weather;
  if (pre.settings.autoWeather && nextDay % 12 === 0) {
    const roll = (nextDay * 17 + nextPopulation * 3) % 100;
    if (roll < 55) nextWeather = 'clear';
    else if (roll < 78) nextWeather = 'overcast';
    else if (roll < 93) nextWeather = 'rain';
    else nextWeather = 'storm';
  }

  let nextState: CityState = {
    ...pre,
    day: nextDay,
    money: nextMoney,
    peakMoney: nextPeak,
    totalRevenue: nextRevenue,
    totalExpenses: nextExpenses,
    population: nextPopulation,
    entities: nextEntities,
    settings: {
      ...pre.settings,
      weather: nextWeather,
    },
  };

  nextState = recomputeCityMetrics(nextState);

  // Career stage progression check
  let stageUnlocked: number | undefined;
  if (nextState.mode === 'career' && nextState.currentStage < STAGES.length) {
    const nonRoadBuildings = nextState.entities.filter((e) => !isRoadType(e.type)).length;
    const nextStageDef = getStageDefinition(nextState.currentStage + 1);
    if (
      nextState.population >= nextStageDef.minPopulation &&
      nonRoadBuildings >= nextStageDef.minBuildings &&
      nextState.services.avgHappiness >= nextStageDef.minHappiness &&
      nextState.totalRevenue >= nextStageDef.minCashEarned
    ) {
      stageUnlocked = nextStageDef.stage;
      nextState = {
        ...nextState,
        currentStage: stageUnlocked,
        unlockedStages: Array.from(new Set([...nextState.unlockedStages, stageUnlocked])),
        money: nextState.money + nextStageDef.bonusGrant,
        peakMoney: Math.max(nextState.peakMoney, nextState.money + nextStageDef.bonusGrant),
      };
    }
  }

  // Scenario victory check
  let scenarioWon = false;
  if (nextState.mode === 'scenario' && !nextState.scenarioCompleted && nextState.scenarioId) {
    const sc = SCENARIOS.find((s) => s.id === nextState.scenarioId);
    if (
      sc &&
      nextState.population >= sc.goalPopulation &&
      nextState.services.avgHappiness >= sc.goalHappiness &&
      nextState.economy.netIncome >= sc.goalNetIncome &&
      nextState.services.trafficFlow >= sc.goalTrafficFlow
    ) {
      nextState = { ...nextState, scenarioCompleted: true };
      scenarioWon = true;
    }
  }

  // Append history point
  const historyPoint = {
    day: nextDay,
    money: nextState.money,
    population: nextState.population,
    happiness: nextState.services.avgHappiness,
    netIncome: nextState.economy.netIncome,
    trafficFlow: nextState.services.trafficFlow,
    landValue: nextState.services.avgLandValue,
  };
  nextState = {
    ...nextState,
    history: [...nextState.history.slice(-(MAX_HISTORY_POINTS - 1)), historyPoint],
  };

  return { state: nextState, stageUnlocked, upgradedCount, scenarioWon };
}

/**
 * Starter highway entrance road connecting the northern edge down into the unlocked central sector.
 */
function createStarterHighwayEntities(): PlacedEntity[] {
  const list: PlacedEntity[] = [];
  for (let z = 0; z <= 14; z++) {
    list.push({
      id: `init_hwy_${z}`,
      type: z <= 9 ? 'road_highway' : 'road_avenue',
      gx: 19,
      gz: z,
      rotation: 0,
      variant: 0,
      level: 1,
      builtDay: 1,
      builtAt: 0,
    });
  }
  for (let x = 15; x <= 23; x++) {
    if (x === 19) continue;
    list.push({
      id: `init_rd_${x}`,
      type: 'road_two_lane',
      gx: x,
      gz: 14,
      rotation: 0,
      variant: 0,
      level: 1,
      builtDay: 1,
      builtAt: 0,
    });
  }
  // Natural pine groves flanking the starter entrance
  const trees: Array<[number, number]> = [
    [13, 12], [14, 12], [13, 13], [25, 12], [26, 12], [26, 13],
    [16, 26], [17, 27], [22, 26], [23, 27],
  ];
  trees.forEach(([gx, gz], idx) => {
    list.push({
      id: `init_tree_${idx}`,
      type: 'trees',
      gx,
      gz,
      rotation: (idx % 4) as 0 | 1 | 2 | 3,
      variant: idx % 4,
      level: 1,
      builtDay: 1,
      builtAt: 0,
    });
  });
  return list;
}

function createScenarioStarterEntities(scenarioId: string): PlacedEntity[] {
  const entities: PlacedEntity[] = [];
  const used = new Set<string>();
  let idx = 0;
  const add = (
    type: BuildingTypeId,
    gx: number,
    gz: number,
    level: 1 | 2 | 3 = 1,
    rot: 0 | 1 | 2 | 3 = 0
  ) => {
    const key = tileKey(gx, gz);
    if (used.has(key)) return;
    used.add(key);
    entities.push({
      id: `sc_${idx++}`,
      type,
      gx,
      gz,
      rotation: rot,
      variant: idx % 4,
      level,
      builtDay: 1,
      builtAt: 0,
      districtId: 'dist_central',
    });
  };

  if (scenarioId === 'gridlock_rescue') {
    for (let x = 12; x <= 27; x++) {
      add('road_street', x, 16);
      add('road_street', x, 20);
      add('road_street', x, 24);
    }
    for (let z = 12; z <= 26; z++) {
      add('road_street', 15, z);
      add('road_street', 19, z);
      add('road_street', 23, z);
    }
    add('office_tower', 17, 18, 2);
    add('office_block', 18, 18, 2);
    add('commercial_block', 21, 18, 2);
    add('shopping_mall', 20, 17, 1);
    add('apartment_large', 16, 22, 2);
    add('apartment_large', 17, 22, 2);
    add('res_medium', 20, 22, 2);
    add('res_medium', 21, 22, 2);
    add('power_plant', 13, 13);
    add('water_tower', 13, 15);
    add('school', 14, 21);
    add('clinic', 22, 21);
    add('park', 18, 19);
    add('industrial_plant', 25, 14);
    add('warehouse', 26, 14);
    return entities;
  }

  // Coastal Gateway / Green Horizon starter hamlet
  for (let z = 0; z <= 22; z++) add(z <= 9 ? 'road_highway' : 'road_two_lane', 19, z);
  for (let x = 14; x <= 24; x++) {
    add('road_two_lane', x, 14);
    add('road_two_lane', x, 19);
  }
  add('solar_array', 14, 12);
  add('water_tower', 15, 12);
  add('house_small', 16, 15);
  add('house_small', 17, 15);
  add('townhouse', 18, 15);
  add('house_small', 16, 16);
  add('townhouse', 17, 16);
  add('shop_small', 20, 15);
  add('retail_plaza', 21, 15);
  add('park', 18, 16);
  add('warehouse', 23, 15);
  add('factory_small', 24, 15);
  add('school', 16, 18);
  add('trees', 14, 16);
  add('trees', 14, 17);
  add('trees', 23, 18);
  add('trees', 24, 18);
  return entities;
}

/**
 * Builds an impressive, realistic coastal metropolis for the animated Main Menu flyover.
 */
export function createShowcaseCityEntities(): PlacedEntity[] {
  const entities: PlacedEntity[] = [];
  const used = new Set<string>();
  let id = 0;
  const add = (
    type: BuildingTypeId,
    gx: number,
    gz: number,
    level: 1 | 2 | 3 = 1,
    rot: 0 | 1 | 2 | 3 = 0
  ) => {
    const k = tileKey(gx, gz);
    if (used.has(k)) return;
    used.add(k);
    entities.push({
      id: `show_${id++}`,
      type,
      gx,
      gz,
      rotation: rot,
      variant: id % 4,
      level,
      builtDay: 1,
      builtAt: 0,
    });
  };

  // North highway spine entering the bay city
  for (let z = 0; z <= 33; z++) {
    add(z < 10 ? 'road_highway' : 'road_boulevard', 19, z);
  }
  // Major East-West boulevards and avenues
  for (let x = 7; x <= 32; x++) {
    add('road_boulevard', x, 14);
    add('road_avenue', x, 20);
    add('road_avenue', x, 26);
    add('road_two_lane', x, 32);
  }
  // Vertical arterial streets
  for (let z = 10; z <= 32; z++) {
    add('road_two_lane', 10, z);
    add('road_avenue', 14, z);
    add('road_avenue', 24, z);
    add('road_two_lane', 29, z);
  }

  // Iconic Downtown Financial Skyline
  add('landmark_tower', 17, 17, 3, 0);
  add('street_decor', 16, 17, 1, 0);
  add('park', 18, 17, 1, 0);
  add('office_tower', 21, 16, 3, 1);
  add('office_tower', 22, 16, 2, 0);
  add('office_tower', 20, 18, 3, 2);
  add('office_tower', 23, 18, 2, 3);
  add('office_block', 21, 19, 2, 0);
  add('office_block', 22, 19, 2, 1);
  add('shopping_mall', 16, 15, 2, 0);
  add('commercial_block', 17, 15, 2, 0);
  add('office_tower', 15, 17, 2, 1);
  add('commercial_block', 15, 18, 2, 2);
  add('hospital', 16, 19, 1, 0);
  add('museum', 18, 19, 1, 0);

  // Grand Waterfront Luxury Towers & Promenade (+Z south coast)
  for (let x = 11; x <= 28; x++) {
    if (x === 14 || x === 19 || x === 24) continue;
    add('road_pedestrian', x, 33);
  }
  add('luxury_condo', 16, 28, 3, 0);
  add('luxury_condo', 17, 28, 2, 1);
  add('luxury_condo', 21, 28, 3, 0);
  add('luxury_condo', 22, 28, 2, 2);
  add('street_decor', 18, 28, 1, 0);
  add('park', 16, 29, 1, 0);
  add('park', 17, 29, 1, 0);
  add('park', 21, 29, 1, 0);
  add('stadium', 26, 22, 1, 0);
  add('university', 12, 22, 1, 0);
  add('rail_terminal', 26, 16, 1, 0);
  add('metro_station', 20, 21, 1, 0);

  // High-density & mid-rise residential quarters (West)
  for (const [gx, gz] of [
    [11, 15], [12, 15], [13, 15], [11, 16], [12, 16], [13, 16],
    [11, 17], [12, 17], [13, 17], [11, 18], [12, 18], [13, 18],
  ]) {
    add((gx + gz) % 2 === 0 ? 'apartment_large' : 'res_medium', gx, gz, (gx % 3) + 1 as 1 | 2 | 3);
  }

  // Suburban coastal neighborhoods (West & South-West)
  for (const [gx, gz] of [
    [8, 21], [9, 21], [8, 22], [9, 22], [8, 23], [9, 23],
    [8, 27], [9, 27], [11, 27], [12, 27], [13, 27],
    [11, 28], [12, 28], [13, 28], [11, 29], [12, 29], [13, 29],
  ]) {
    add((gx + gz) % 3 === 0 ? 'house_small' : 'townhouse', gx, gz, 1, ((gx + gz) % 4) as 0 | 1 | 2 | 3);
  }

  // Commercial & retail strips
  for (const [gx, gz] of [
    [15, 21], [16, 21], [17, 21], [18, 21], [21, 21], [22, 21], [23, 21],
    [15, 25], [16, 25], [17, 25], [20, 25], [21, 25], [22, 25],
  ]) {
    add((gx + gz) % 2 === 0 ? 'commercial_block' : 'retail_plaza', gx, gz, 2, (gx % 4) as 0 | 1 | 2 | 3);
  }
  add('school', 12, 25, 1, 0);
  add('fire_station', 23, 22, 1, 0);
  add('police_station', 18, 25, 1, 0);

  // Industrial & logistics park (East / North-East)
  add('power_plant', 30, 12, 1, 0);
  add('solar_array', 31, 12, 1, 0);
  add('water_treatment', 30, 16, 1, 0);
  add('recycling_center', 31, 16, 1, 0);
  add('logistics_hub', 30, 18, 2, 0);
  add('industrial_plant', 31, 19, 1, 0);
  add('factory_small', 30, 21, 1, 0);
  add('warehouse', 31, 21, 1, 0);
  add('warehouse', 30, 23, 1, 2);
  add('factory_small', 31, 23, 1, 1);

  // Parks & pine buffer groves
  for (const [gx, gz] of [
    [8, 15], [8, 16], [8, 17], [9, 16], [9, 18], [9, 24], [8, 25],
    [25, 27], [26, 27], [27, 27], [28, 27], [28, 28], [27, 29], [28, 29],
    [15, 11], [16, 11], [17, 11], [21, 11], [22, 11], [23, 11],
  ]) {
    add((gx + gz) % 3 === 0 ? 'park' : 'trees', gx, gz, 1, (gx % 4) as 0 | 1 | 2 | 3);
  }

  return entities;
}
